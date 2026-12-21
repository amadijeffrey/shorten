terraform {
  required_version = ">= 1.6"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  # The bucket is created by hand before the first init (see README):
  #   terraform init -backend-config="bucket=PROJECT_ID-tfstate"
  backend "gcs" {
    prefix = "shorten/prod"
  }
}

# Authenticates with Application Default Credentials (gcloud auth application-default login).
provider "google" {
  project = var.project_id
  region  = var.region

  # User ADC has no project of its own; some APIs (e.g. API Keys) reject calls
  # without a quota project, so bill API usage to this project explicitly.
  user_project_override = true
  billing_project       = var.project_id
}
