resource "google_service_account" "runtime" {
  for_each     = toset(["write", "redirect", "migrate"])
  account_id   = "shorten-${each.key}"
  display_name = "shorten ${each.key}"

  depends_on = [google_project_service.apis]
}

resource "google_service_account" "build" {
  account_id   = "shorten-build"
  display_name = "shorten Cloud Build"

  depends_on = [google_project_service.apis]
}

locals {
  # Which runtime identity may read which secret.
  secret_readers = {
    "database-url/write"    = { secret = "database-url", sa = "write" }
    "database-url/redirect" = { secret = "database-url", sa = "redirect" }
    "database-url/migrate"  = { secret = "database-url", sa = "migrate" }
    "id-scramble-key/write" = { secret = "id-scramble-key", sa = "write" }
    "webrisk-api-key/write" = { secret = "webrisk-api-key", sa = "write" }
  }
}

resource "google_secret_manager_secret_iam_member" "readers" {
  for_each  = local.secret_readers
  secret_id = google_secret_manager_secret.app[each.value.secret].id
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.runtime[each.value.sa].member
}

# --- Cloud Build: push images, run migrations, deploy both services ---

resource "google_project_iam_member" "build" {
  for_each = toset(["roles/logging.logWriter", "roles/run.developer"])
  project  = var.project_id
  role     = each.value
  member   = google_service_account.build.member
}

resource "google_artifact_registry_repository_iam_member" "build_push" {
  location   = google_artifact_registry_repository.images.location
  repository = google_artifact_registry_repository.images.name
  role       = "roles/artifactregistry.writer"
  member     = google_service_account.build.member
}

# Deploying a service or job that runs as another service account needs actAs on it.
resource "google_service_account_iam_member" "build_act_as" {
  for_each           = google_service_account.runtime
  service_account_id = each.value.name
  role               = "roles/iam.serviceAccountUser"
  member             = google_service_account.build.member
}

resource "google_storage_bucket_iam_member" "build_source" {
  bucket = google_storage_bucket.build_source.name
  role   = "roles/storage.objectViewer"
  member = google_service_account.build.member
}
