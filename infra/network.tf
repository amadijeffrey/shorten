resource "google_compute_network" "main" {
  name                    = "shorten"
  auto_create_subnetworks = false

  depends_on = [google_project_service.apis]
}

# Cloud Run instances take their egress IPs from here (Direct VPC egress).
# Google recommends ~2x max instances worth of addresses; /24 leaves plenty.
resource "google_compute_subnetwork" "run" {
  name                     = "shorten-run"
  region                   = var.region
  network                  = google_compute_network.main.id
  ip_cidr_range            = "10.10.0.0/24"
  private_ip_google_access = true
}

# Private services access: the range Cloud SQL and Memorystore get their
# private IPs from, peered into this VPC.
resource "google_compute_global_address" "services" {
  name          = "shorten-services"
  purpose       = "VPC_PEERING"
  address_type  = "INTERNAL"
  prefix_length = 16
  network       = google_compute_network.main.id
}

resource "google_service_networking_connection" "services" {
  network                 = google_compute_network.main.id
  service                 = "servicenetworking.googleapis.com"
  reserved_peering_ranges = [google_compute_global_address.services.name]

  # Deleting the peering fails while Google still holds producer resources.
  deletion_policy = "ABANDON"
}
