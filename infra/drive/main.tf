data "cloudflare_zone" "this" {
  filter = {
    name = var.zone_name
  }
}

locals {
  account_id  = data.cloudflare_zone.this.account.id
  hostname    = "${var.hostname_label}.${var.zone_name}"
  team_domain = "${var.access_team_name}.cloudflareaccess.com"
  worker_path = "${var.web_dist_dir}/worker.js"
}

resource "cloudflare_r2_bucket" "drive" {
  account_id = local.account_id
  name       = var.bucket_name
}

resource "cloudflare_zero_trust_access_identity_provider" "otp" {
  account_id = local.account_id
  name       = "One-time PIN"
  type       = "onetimepin"
  config     = {}
}

resource "cloudflare_zero_trust_access_policy" "owner" {
  account_id = local.account_id
  name       = "Owner"
  decision   = "allow"

  include = [
    for email in var.allowed_emails : {
      email = {
        email = email
      }
    }
  ]
}

resource "cloudflare_zero_trust_access_application" "drive" {
  account_id                = local.account_id
  name                      = local.hostname
  type                      = "self_hosted"
  domain                    = local.hostname
  allowed_idps              = [cloudflare_zero_trust_access_identity_provider.otp.id]
  auto_redirect_to_identity = true
  session_duration          = var.session_duration

  policies = [
    {
      id         = cloudflare_zero_trust_access_policy.owner.id
      precedence = 1
    }
  ]
}

resource "random_password" "share_secret" {
  length  = 48
  special = false
}

resource "cloudflare_zero_trust_access_policy" "share_public" {
  account_id = local.account_id
  name       = "Share links"
  decision   = "bypass"

  include = [
    {
      everyone = {}
    }
  ]
}

resource "cloudflare_zero_trust_access_application" "share" {
  account_id = local.account_id
  name       = "${local.hostname} share links"
  type       = "self_hosted"
  domain     = "${local.hostname}/s/*"

  policies = [
    {
      id         = cloudflare_zero_trust_access_policy.share_public.id
      precedence = 1
    }
  ]
}

resource "cloudflare_workers_script" "drive" {
  account_id         = local.account_id
  script_name        = var.script_name
  main_module        = "worker.js"
  content_file       = local.worker_path
  content_sha256     = filesha256(local.worker_path)
  compatibility_date = "2026-08-22"

  assets = {
    directory = "${var.web_dist_dir}/assets"
    config = {
      run_worker_first = true
    }
  }

  bindings = [
    {
      name        = "BUCKET"
      type        = "r2_bucket"
      bucket_name = cloudflare_r2_bucket.drive.name
    },
    {
      name = "ASSETS"
      type = "assets"
    },
    {
      name = "ACCESS_AUD"
      type = "plain_text"
      text = cloudflare_zero_trust_access_application.drive.aud
    },
    {
      name = "ACCESS_TEAM_DOMAIN"
      type = "plain_text"
      text = local.team_domain
    },
    {
      name = "SHARE_SECRET"
      type = "secret_text"
      text = random_password.share_secret.result
    }
  ]
}

resource "cloudflare_workers_script_subdomain" "drive" {
  account_id       = local.account_id
  script_name      = cloudflare_workers_script.drive.script_name
  enabled          = false
  previews_enabled = false
}

resource "cloudflare_workers_custom_domain" "drive" {
  account_id = local.account_id
  hostname   = local.hostname
  service    = cloudflare_workers_script.drive.script_name
  zone_id    = data.cloudflare_zone.this.id
}
