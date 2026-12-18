# Bucket and endpoint come from infra/backend.tfbackend (gitignored): terraform init -backend-config=../backend.tfbackend
terraform {
  backend "s3" {
    key                         = "cloudflare.tfstate"
    region                      = "auto"
    use_lockfile                = true
    use_path_style              = true
    skip_credentials_validation = true
    skip_metadata_api_check     = true
    skip_region_validation      = true
    skip_requesting_account_id  = true
    skip_s3_checksum            = true
  }
}
