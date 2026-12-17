data "cloudflare_zone" "this" {
  filter = {
    name = var.zone_name
  }
}

resource "cloudflare_dns_record" "this" {
  for_each = var.dns_records

  zone_id  = data.cloudflare_zone.this.id
  name     = each.value.name == "@" ? var.zone_name : "${each.value.name}.${var.zone_name}"
  type     = each.value.type
  content  = each.value.content
  proxied  = each.value.proxied
  ttl      = each.value.ttl
  priority = each.value.priority
}

resource "cloudflare_zone_setting" "this" {
  for_each = var.zone_settings

  zone_id    = data.cloudflare_zone.this.id
  setting_id = each.key
  value      = each.value
}

resource "cloudflare_zone_dnssec" "this" {
  zone_id = data.cloudflare_zone.this.id
  status  = var.dnssec_enabled ? "active" : "disabled"

  lifecycle {
    # Destroying it while a DS record is at the registry breaks resolution.
    prevent_destroy = true
  }
}
