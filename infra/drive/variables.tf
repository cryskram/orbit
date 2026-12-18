variable "zone_name" {
  type = string
}

variable "hostname_label" {
  type    = string
  default = "files"
}

variable "bucket_name" {
  type = string
}

variable "allowed_emails" {
  type = list(string)
}

variable "access_team_name" {
  type        = string
  description = "Existing Zero Trust team name, created once via dashboard onboarding (Free plan)."
}

variable "session_duration" {
  type    = string
  default = "24h"
}

variable "script_name" {
  type    = string
  default = "orbit-drive"
}

variable "web_dist_dir" {
  type    = string
  default = "../../web/dist"
}
