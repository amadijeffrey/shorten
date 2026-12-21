locals {
  https    = var.domain != ""
  base_url = local.https ? "https://${var.domain}" : "http://${google_compute_global_address.lb.address}"
}

resource "google_compute_global_address" "lb" {
  name = "shorten-lb"

  depends_on = [google_project_service.apis]
}

resource "google_compute_region_network_endpoint_group" "app" {
  for_each = {
    write    = google_cloud_run_v2_service.write.name
    redirect = google_cloud_run_v2_service.redirect.name
  }
  name                  = "shorten-${each.key}"
  region                = var.region
  network_endpoint_type = "SERVERLESS"

  cloud_run {
    service = each.value
  }
}

# Per-IP limit on writes; the local nginx equivalent is 10 r/s with burst 20.
resource "google_compute_security_policy" "writes" {
  name = "shorten-writes"
  type = "CLOUD_ARMOR"

  rule {
    action      = "throttle"
    priority    = 1000
    description = "Rate limit writes per client IP"

    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }

    rate_limit_options {
      conform_action = "allow"
      exceed_action  = "deny(429)"
      enforce_on_key = "IP"

      rate_limit_threshold {
        count        = 600
        interval_sec = 60
      }
    }
  }

  rule {
    action      = "allow"
    priority    = 2147483647
    description = "Default allow"

    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
  }
}

resource "google_compute_backend_service" "write" {
  name                  = "shorten-write"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  security_policy       = google_compute_security_policy.writes.id

  backend {
    group = google_compute_region_network_endpoint_group.app["write"].id
  }
}

resource "google_compute_backend_service" "redirect" {
  name                  = "shorten-redirect"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  enable_cdn            = true

  # The app sets Cache-Control: 301s for a day, 404s no-store.
  cdn_policy {
    cache_mode = "USE_ORIGIN_HEADERS"

    # Redirects ignore query strings, so leaving them out of the key stops
    # `?anything` from bypassing the cache and hitting the origin.
    cache_key_policy {
      include_host         = true
      include_protocol     = true
      include_query_string = false
    }
  }

  backend {
    group = google_compute_region_network_endpoint_group.app["redirect"].id
  }
}

resource "google_compute_url_map" "app" {
  name            = "shorten"
  default_service = google_compute_backend_service.redirect.id

  host_rule {
    hosts        = ["*"]
    path_matcher = "app"
  }

  path_matcher {
    name            = "app"
    default_service = google_compute_backend_service.redirect.id

    path_rule {
      paths   = ["/api/*"]
      service = google_compute_backend_service.write.id
    }
  }
}

# --- HTTPS, only when a domain is set ---

resource "google_compute_managed_ssl_certificate" "app" {
  count = local.https ? 1 : 0
  name  = "shorten-cert"

  managed {
    domains = [var.domain]
  }
}

resource "google_compute_target_https_proxy" "app" {
  count            = local.https ? 1 : 0
  name             = "shorten-https"
  url_map          = google_compute_url_map.app.id
  ssl_certificates = [google_compute_managed_ssl_certificate.app[0].id]
}

resource "google_compute_global_forwarding_rule" "https" {
  count                 = local.https ? 1 : 0
  name                  = "shorten-https"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  ip_address            = google_compute_global_address.lb.id
  port_range            = "443"
  target                = google_compute_target_https_proxy.app[0].id
}

resource "google_compute_url_map" "https_redirect" {
  count = local.https ? 1 : 0
  name  = "shorten-https-redirect"

  default_url_redirect {
    https_redirect         = true
    redirect_response_code = "MOVED_PERMANENTLY_DEFAULT"
    strip_query            = false
  }
}

# --- HTTP: serves the app without a domain, otherwise redirects to HTTPS ---

resource "google_compute_target_http_proxy" "app" {
  name    = "shorten-http"
  url_map = local.https ? google_compute_url_map.https_redirect[0].id : google_compute_url_map.app.id
}

resource "google_compute_global_forwarding_rule" "http" {
  name                  = "shorten-http"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  ip_address            = google_compute_global_address.lb.id
  port_range            = "80"
  target                = google_compute_target_http_proxy.app.id
}
