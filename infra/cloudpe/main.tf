data "openstack_networking_network_v2" "external" {
  external = true
}

data "openstack_images_image_v2" "ubuntu" {
  name        = var.image_name
  most_recent = true
}

resource "openstack_networking_network_v2" "orbit" {
  name = var.name
}

resource "openstack_networking_subnet_v2" "orbit" {
  name            = var.name
  network_id      = openstack_networking_network_v2.orbit.id
  cidr            = var.subnet_cidr
  ip_version      = 4
  dns_nameservers = var.dns_nameservers
}

resource "openstack_networking_router_v2" "orbit" {
  name                = var.name
  external_network_id = data.openstack_networking_network_v2.external.id
}

resource "openstack_networking_router_interface_v2" "orbit" {
  router_id = openstack_networking_router_v2.orbit.id
  subnet_id = openstack_networking_subnet_v2.orbit.id
}

# No ingress rules: Cloudflare Tunnel and Tailscale only dial out.
resource "openstack_networking_secgroup_v2" "orbit" {
  name        = var.name
  description = "Egress only"
}

resource "openstack_compute_keypair_v2" "admin" {
  name       = var.name
  public_key = var.ssh_public_key
}

resource "openstack_compute_instance_v2" "orbit" {
  name            = var.name
  flavor_name     = var.flavor_name
  key_pair        = openstack_compute_keypair_v2.admin.name
  security_groups = [openstack_networking_secgroup_v2.orbit.name]
  user_data = templatefile("${path.module}/cloud-init.yaml", {
    hostname           = var.name
    tailscale_auth_key = var.tailscale_auth_key
  })

  block_device {
    uuid                  = data.openstack_images_image_v2.ubuntu.id
    source_type           = "image"
    destination_type      = "volume"
    volume_size           = 30
    volume_type           = "default"
    boot_index            = 0
    delete_on_termination = true
  }

  network {
    uuid = openstack_networking_network_v2.orbit.id
  }

  depends_on = [openstack_networking_router_interface_v2.orbit]

  # A new auth key or a re-uploaded image must not replace the VM and its boot volume.
  lifecycle {
    ignore_changes = [user_data, block_device]
  }
}
