locals {
  redis_url = "redis://${google_redis_instance.cache.host}:${google_redis_instance.cache.port}"
}

resource "google_cloud_run_v2_service" "write" {
  name     = "shorten-write"
  location = var.region
  # Only reachable through the load balancer, so Cloud Armor can't be bypassed.
  ingress = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"

  template {
    service_account = google_service_account.runtime["write"].email

    scaling {
      min_instance_count = 0
      max_instance_count = var.write_max_instances
    }

    vpc_access {
      network_interfaces {
        network    = google_compute_network.main.name
        subnetwork = google_compute_subnetwork.run.name
      }
      egress = "PRIVATE_RANGES_ONLY"
    }

    containers {
      image = var.image

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }

      env {
        name  = "MODE"
        value = "write"
      }
      env {
        name  = "BASE_URL"
        value = local.base_url
      }
      env {
        name  = "REDIS_URL"
        value = local.redis_url
      }
      env {
        name  = "URL_SCANNER"
        value = "webrisk"
      }
      env {
        name  = "ID_BLOCK_SIZE"
        value = "1000"
      }
      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["database-url"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "ID_SCRAMBLE_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["id-scramble-key"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "WEB_RISK_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["webrisk-api-key"].secret_id
            version = "latest"
          }
        }
      }

      startup_probe {
        http_get {
          path = "/healthz"
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].containers[0].image, client, client_version]
    precondition {
      condition     = var.image != ""
      error_message = "Set var.image to the first built image (see infra/README.md)."
    }
  }

  depends_on = [
    google_secret_manager_secret_version.app,
    google_secret_manager_secret_iam_member.readers,
  ]
}

resource "google_cloud_run_v2_service" "redirect" {
  name     = "shorten-redirect"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"

  template {
    service_account = google_service_account.runtime["redirect"].email

    scaling {
      min_instance_count = var.redirect_min_instances
      max_instance_count = var.redirect_max_instances
    }

    vpc_access {
      network_interfaces {
        network    = google_compute_network.main.name
        subnetwork = google_compute_subnetwork.run.name
      }
      egress = "PRIVATE_RANGES_ONLY"
    }

    containers {
      image = var.image

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }

      env {
        name  = "MODE"
        value = "redirect"
      }
      env {
        name  = "REDIS_URL"
        value = local.redis_url
      }
      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["database-url"].secret_id
            version = "latest"
          }
        }
      }

      startup_probe {
        http_get {
          path = "/healthz"
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].containers[0].image, client, client_version]
    precondition {
      condition     = var.image != ""
      error_message = "Set var.image to the first built image (see infra/README.md)."
    }
  }

  depends_on = [
    google_secret_manager_secret_version.app,
    google_secret_manager_secret_iam_member.readers,
  ]
}

# Requests arrive through the public load balancer, so they are unauthenticated;
# ingress above is what keeps the services off the open internet.
resource "google_cloud_run_v2_service_iam_member" "public" {
  for_each = {
    write    = google_cloud_run_v2_service.write.name
    redirect = google_cloud_run_v2_service.redirect.name
  }
  name     = each.value
  location = var.region
  role     = "roles/run.invoker"
  member   = "allUsers"
}

resource "google_cloud_run_v2_job" "migrate" {
  name     = "shorten-migrate"
  location = var.region

  template {
    task_count = 1

    template {
      service_account = google_service_account.runtime["migrate"].email
      max_retries     = 0
      timeout         = "300s"

      vpc_access {
        network_interfaces {
          network    = google_compute_network.main.name
          subnetwork = google_compute_subnetwork.run.name
        }
        egress = "PRIVATE_RANGES_ONLY"
      }

      containers {
        image   = var.image
        command = ["node"]
        args    = ["dist/migrate.js"]

        env {
          name = "DATABASE_URL"
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.app["database-url"].secret_id
              version = "latest"
            }
          }
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].template[0].containers[0].image, client, client_version]
    precondition {
      condition     = var.image != ""
      error_message = "Set var.image to the first built image (see infra/README.md)."
    }
  }

  depends_on = [
    google_secret_manager_secret_version.app,
    google_secret_manager_secret_iam_member.readers,
  ]
}
