variable "zone_name" {
  type = string
}

variable "bucket_name" {
  type = string
}

data "cloudflare_zone" "this" {
  filter = {
    name = var.zone_name
  }
}

resource "cloudflare_r2_bucket" "tfstate" {
  account_id = data.cloudflare_zone.this.account.id
  name       = var.bucket_name

  lifecycle {
    prevent_destroy = true
  }
}
