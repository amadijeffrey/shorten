# Changing this key after codes exist lets new codes collide with old ones.
resource "random_password" "scramble_key" {
  length  = 48
  special = false

  lifecycle {
    prevent_destroy = true
  }
}

resource "google_apikeys_key" "webrisk" {
  name         = "shorten-webrisk"
  display_name = "shorten Web Risk"

  restrictions {
    api_targets {
      service = "webrisk.googleapis.com"
    }
  }

  depends_on = [google_project_service.apis]
}

locals {
  # node-postgres treats a bare sslmode=require as verify-full, which fails
  # against Cloud SQL's private IP; uselibpqcompat keeps libpq semantics (encrypt).
  database_url = format(
    "postgres://%s:%s@%s:5432/%s?uselibpqcompat=true&sslmode=require",
    google_sql_user.app.name,
    random_password.db.result,
    google_sql_database_instance.main.private_ip_address,
    google_sql_database.app.name,
  )

  secret_values = {
    "database-url"    = local.database_url
    "id-scramble-key" = random_password.scramble_key.result
    "webrisk-api-key" = google_apikeys_key.webrisk.key_string
  }
}

resource "google_secret_manager_secret" "app" {
  for_each  = toset(["database-url", "id-scramble-key", "webrisk-api-key"])
  secret_id = "shorten-${each.key}"

  replication {
    auto {}
  }

  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret_version" "app" {
  for_each    = google_secret_manager_secret.app
  secret      = each.value.id
  secret_data = local.secret_values[each.key]
}
