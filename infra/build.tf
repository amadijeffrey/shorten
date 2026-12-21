resource "google_artifact_registry_repository" "images" {
  repository_id = "shorten"
  location      = var.region
  format        = "DOCKER"

  depends_on = [google_project_service.apis]
}

# Where `gcloud builds submit` uploads source for manual builds. Kept separate so
# the build identity never gets read access to anything else (e.g. Terraform state).
resource "google_storage_bucket" "build_source" {
  name                        = "${var.project_id}-build-source"
  location                    = var.region
  uniform_bucket_level_access = true
  force_destroy               = true

  lifecycle_rule {
    condition {
      age = 7
    }
    action {
      type = "Delete"
    }
  }
}

# The GitHub connection itself needs a one-time OAuth approval in the console,
# so it is created there and referenced here by name.
resource "google_cloudbuildv2_repository" "app" {
  count             = var.github_connection == "" ? 0 : 1
  name              = "shorten"
  location          = var.region
  parent_connection = var.github_connection
  remote_uri        = var.github_repo_url
}

resource "google_cloudbuild_trigger" "main" {
  count           = var.github_connection == "" ? 0 : 1
  name            = "shorten-main"
  location        = var.region
  description     = "Test, build, push, migrate and deploy on every push to main."
  service_account = google_service_account.build.id
  filename        = "cloudbuild.yaml"

  repository_event_config {
    repository = google_cloudbuildv2_repository.app[0].id
    push {
      branch = "^main$"
    }
  }

  substitutions = {
    _REGION = var.region
  }

  depends_on = [
    google_project_iam_member.build,
    google_artifact_registry_repository_iam_member.build_push,
    google_service_account_iam_member.build_act_as,
  ]
}
