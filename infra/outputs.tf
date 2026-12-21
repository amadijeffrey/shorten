output "lb_ip" {
  description = "Point the domain's A record here."
  value       = google_compute_global_address.lb.address
}

output "base_url" {
  value = local.base_url
}

output "image_repository" {
  value = "${google_artifact_registry_repository.images.location}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.images.repository_id}/shorten"
}

output "build_service_account" {
  value = google_service_account.build.id
}

output "build_source_bucket" {
  value = google_storage_bucket.build_source.name
}
