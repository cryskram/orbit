variable "name" {
  type    = string
  default = "orbit"
}

variable "flavor_name" {
  type    = string
  default = "a.cpu1.4g"
}

variable "image_name" {
  description = "Ubuntu 24.04 image name as listed in the CloudPe dashboard."
  type        = string
}

variable "subnet_cidr" {
  description = "Private IPv4 range for the VM network."
  type        = string
}

variable "dns_nameservers" {
  type = list(string)
}

variable "ssh_public_key" {
  type = string
}

variable "tailscale_auth_key" {
  description = "Single-use, pre-approved, short-expiry key. It is stored in Terraform state and instance metadata."
  type        = string
  sensitive   = true
}
