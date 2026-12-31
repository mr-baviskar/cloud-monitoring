provider "aws" {
  region = var.aws_region

  # Every resource inherits these tags; merged per-module with local.common_tags.
  default_tags {
    tags = local.common_tags
  }
}
