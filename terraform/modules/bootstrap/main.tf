# -----------------------------------------------------------------------------
# Bootstrap module — Terraform remote state backend.
#
# Creates the S3 bucket (versioned, encrypted, public access blocked) used to
# store Terraform state, plus an optional DynamoDB table for state locking.
#
# IMPORTANT: this module is applied ONCE, by hand, with LOCAL state (it cannot
# store its own state in the bucket it is creating). See terraform/README.md
# for the bootstrap procedure. `terraform apply` is NOT run by this project/CI.
#
# COST: S3 storage/requests (pennies) + DynamoDB on-demand (effectively free at
# this scale). See terraform/README.md.
# -----------------------------------------------------------------------------

locals {
  create_lock_table = var.enable_lock_table && var.dynamodb_table_name != ""
}

resource "aws_s3_bucket" "state" {
  bucket        = var.bucket_name
  force_destroy = var.force_destroy

  tags = merge(var.tags, {
    Name = var.bucket_name
  })
}

resource "aws_s3_bucket_versioning" "state" {
  bucket = aws_s3_bucket.state.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "state" {
  bucket = aws_s3_bucket.state.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }

    bucket_key_enabled = true
  }
}

resource "aws_s3_bucket_public_access_block" "state" {
  bucket = aws_s3_bucket.state.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_dynamodb_table" "lock" {
  count = local.create_lock_table ? 1 : 0

  name         = var.dynamodb_table_name
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "LockID"

  attribute {
    name = "LockID"
    type = "S"
  }

  tags = merge(var.tags, {
    Name = var.dynamodb_table_name
  })
}
