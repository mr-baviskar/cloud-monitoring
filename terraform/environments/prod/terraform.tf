terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.60"
    }
  }

  # ---------------------------------------------------------------------------
  # Remote state (OPTIONAL — this project never applies with a configured
  # backend; CI runs `terraform init -backend=false`).
  #
  # To enable remote state, first bootstrap the backend (see
  # terraform/modules/bootstrap and terraform/README.md), then either uncomment
  # the block below, or keep a partial `backend "s3" {}` and supply the values
  # at init time with -backend-config:
  #
  #   terraform init \
  #     -backend-config="bucket=<state-bucket>" \
  #     -backend-config="key=prod/terraform.tfstate" \
  #     -backend-config="region=us-east-1" \
  #     -backend-config="dynamodb_table=<lock-table>" \
  #     -backend-config="encrypt=true"
  #
  # backend "s3" {}
  # ---------------------------------------------------------------------------
}
