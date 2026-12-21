variable "project_id" {
  description = "GCP project to deploy into."
  type        = string
}

variable "region" {
  description = "Region for every regional resource."
  type        = string
  default     = "europe-central2"
}

variable "image" {
  description = <<-EOT
    Image the Cloud Run services and migrate job are created with. Only used at
    creation: after that Cloud Build deploys new images and Terraform ignores them.
    Empty is fine until the first image is built (only APIs and the registry exist then).
  EOT
  type        = string
  default     = ""
}

variable "domain" {
  description = "Public domain for short links (e.g. sho.rt). Empty serves plain HTTP on the load balancer IP."
  type        = string
  default     = ""
}

variable "db_tier" {
  description = "Cloud SQL machine tier (Enterprise edition)."
  type        = string
  default     = "db-custom-1-3840"
}

variable "write_max_instances" {
  description = "Upper bound on write instances. Each holds up to 10 Postgres connections."
  type        = number
  default     = 3
}

variable "redirect_max_instances" {
  description = "Upper bound on redirect instances. Each holds up to 10 Postgres connections."
  type        = number
  default     = 5
}

variable "redirect_min_instances" {
  description = "Warm redirect instances, to avoid cold starts on the hot path."
  type        = number
  default     = 1
}

variable "github_connection" {
  description = <<-EOT
    Name of the Cloud Build GitHub connection, created once in the console (see
    README). Empty skips the repository link and the push-to-main trigger.
  EOT
  type        = string
  default     = ""
}

variable "github_repo_url" {
  description = "HTTPS clone URL of the GitHub repository."
  type        = string
  default     = "https://github.com/amadijeffrey/shorten.git"
}
