locals {
  services = toset([
    "apikeys.googleapis.com",
    "artifactregistry.googleapis.com",
    "cloudbuild.googleapis.com",
    "compute.googleapis.com",
    "iam.googleapis.com",
    "redis.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
    "servicenetworking.googleapis.com",
    "sqladmin.googleapis.com",
    "webrisk.googleapis.com",
  ])
}

resource "google_project_service" "apis" {
  for_each = local.services
  service  = each.value

  # Leave APIs on if this stack is destroyed; other things may depend on them.
  disable_on_destroy = false
}
