variable "zone_name" {
  type = string
}

variable "dns_records" {
  type = map(object({
    name     = string
    type     = string
    content  = string
    proxied  = optional(bool, false)
    ttl      = optional(number, 1)
    priority = optional(number)
  }))
}

variable "zone_settings" {
  type = map(string)
}

variable "dnssec_enabled" {
  type    = bool
  default = true
}

variable "import_record_ids" {
  type    = map(string)
  default = {}
}
