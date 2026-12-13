terraform {
  required_version = ">= 1.6"

  required_providers {
    openstack = {
      source  = "terraform-provider-openstack/openstack"
      version = "~> 3.5"
    }
  }
}

# Credentials come from OS_AUTH_URL, OS_REGION_NAME, OS_APPLICATION_CREDENTIAL_ID
# and OS_APPLICATION_CREDENTIAL_SECRET; never put them in files.
provider "openstack" {}
