resource "random_password" "db" {
  length = 32
  # Kept URL-safe: the password is embedded in DATABASE_URL.
  special = false
}

resource "google_sql_database_instance" "main" {
  name                = "shorten-pg"
  region              = var.region
  database_version    = "POSTGRES_17"
  deletion_protection = true

  settings {
    # Postgres 16+ defaults to Enterprise Plus, which does not offer db-custom tiers.
    edition                     = "ENTERPRISE"
    tier                        = var.db_tier
    availability_type           = "ZONAL"
    disk_type                   = "PD_SSD"
    disk_size                   = 10
    disk_autoresize             = true
    deletion_protection_enabled = true

    ip_configuration {
      ipv4_enabled    = false
      private_network = google_compute_network.main.id
      ssl_mode        = "ENCRYPTED_ONLY"
    }

    backup_configuration {
      enabled                        = true
      point_in_time_recovery_enabled = true
      start_time                     = "02:00"
    }

    # Set explicitly rather than relying on the tier default. Budget:
    # (write_max_instances + redirect_max_instances) x 10 + migrate job.
    database_flags {
      name  = "max_connections"
      value = "100"
    }
  }

  depends_on = [google_service_networking_connection.services]
}

resource "google_sql_database" "app" {
  name     = "shorten"
  instance = google_sql_database_instance.main.name
}

resource "google_sql_user" "app" {
  name     = "shorten"
  instance = google_sql_database_instance.main.name
  password = random_password.db.result
}

resource "google_redis_instance" "cache" {
  name               = "shorten-cache"
  region             = var.region
  tier               = "BASIC"
  memory_size_gb     = 1
  redis_version      = "REDIS_7_0"
  authorized_network = google_compute_network.main.id
  connect_mode       = "PRIVATE_SERVICE_ACCESS"

  # Memorystore defaults to volatile-lru, which never evicts keys without a TTL.
  redis_configs = {
    "maxmemory-policy" = "allkeys-lru"
  }

  depends_on = [google_service_networking_connection.services]
}
