import {
  for_each = var.import_record_ids
  to       = cloudflare_dns_record.this[each.key]
  id       = "${data.cloudflare_zone.this.id}/${each.value}"
}

import {
  for_each = var.zone_settings
  to       = cloudflare_zone_setting.this[each.key]
  id       = "${data.cloudflare_zone.this.id}/${each.key}"
}

import {
  to = cloudflare_zone_dnssec.this
  id = data.cloudflare_zone.this.id
}
