# Sentinel — Terraform infrastructure

Infrastructure-as-code for the parts of Sentinel that are **not** serverless:
the always-on **background worker** (the process in `worker/index.ts`) and the
network it lives in. The Next.js frontend deploys to Vercel and is **not**
managed here.

> **`terraform apply` is never run by this project or its CI.** CI only runs
> `terraform fmt -check` + `terraform validate` (with `-backend=false`). Any
> real `apply` is a deliberate, manual, credentialed action taken by an operator.

## What lives here

```text
terraform/
├── README.md                     # this file
├── modules/
│   ├── network/                  # VPC, 2 public subnets (2 AZs), IGW, route table, SGs
│   │   ├── main.tf
│   │   ├── variables.tf
│   │   └── outputs.tf
│   ├── worker/                   # IAM role/profile, CloudWatch log group, EC2 instance
│   │   ├── main.tf
│   │   ├── variables.tf
│   │   ├── outputs.tf
│   │   └── templates/
│   │       └── user_data.sh.tftpl
│   └── bootstrap/                # S3 remote-state bucket (+ optional DynamoDB lock)
│       ├── main.tf
│       ├── variables.tf
│       └── outputs.tf
└── environments/
    ├── dev/                      # composes the modules with dev sizing (t3.micro)
    │   ├── terraform.tf          # required_version + pinned providers + commented backend
    │   ├── providers.tf          # aws provider (+ default_tags)
    │   ├── variables.tf
    │   ├── main.tf               # module "network" + module "worker"
    │   ├── outputs.tf
    │   └── terraform.tfvars.example
    └── prod/                     # prod sizing (t3.small), stricter settings
        └── (same file set)
```

## Prerequisites

- **Terraform >= 1.6** (`terraform -version`). The `dev`/`prod` stacks pin the
  AWS provider to `~> 5.60`.
- **AWS credentials** in the environment, e.g. `AWS_ACCESS_KEY_ID` /
  `AWS_SECRET_ACCESS_KEY` (or an SSO/profile). The provider picks these up
  automatically — nothing is hardcoded and **no account IDs appear in the code**.
- A **worker container image** pushed to a registry reachable from EC2 (an ECR
  URI works and is the recommended path; the module grants ECR pull when you set
  `ecr_registry`).

## What gets created

| Module | Resources | Cost |
| :--- | :--- | :--- |
| `network` | VPC, Internet Gateway, 2 public subnets across 2 AZs, public route table + associations, worker security group (egress-only + optional SSH), optional RDS security group | VPC/subnets/IGW are free; **no NAT Gateway** (deliberately avoided) |
| `worker` | IAM role + instance profile, CloudWatch log group, 1× EC2 instance (Amazon Linux 2023) with Docker + Compose plugin, running the worker image | **EC2 t3.micro/t3.small** (hourly) + **CloudWatch Logs** ingestion/storage + EBS |
| `bootstrap` | Versioned/encrypted S3 bucket with public access blocked, optional DynamoDB lock table | S3 Pennies + DynamoDB on-demand (effectively free at this scale) |

### Cost awareness

The only meaningful recurring cost is the **EC2 instance** (plus its EBS volume
and CloudWatch Logs). At the defaults (`t3.micro`, 20 GiB gp3) this is a few
dollars per month; `t3.small` and longer log retention cost somewhat more.
**Nothing is deployed automatically** — `apply` is manual, so no cost is
incurred until an operator runs it. Remember to `terraform destroy` throwaway
environments.

## Bootstrap the remote state backend (once)

The `bootstrap` module creates the S3 bucket + DynamoDB table used by the
environment backends. Because it *creates the bucket that would hold its own
state*, it is applied **with local state**:

```bash
cd terraform/modules/bootstrap

# Minimal: write a small root config that calls this module, or copy the
# module into a scratch directory. Example (ad-hoc root):
terraform init
terraform apply \
  -var 'bucket_name=sentinel-tfstate-<account>-<region>' \
  -var 'dynamodb_table_name=sentinel-tf-lock'
```

The bucket name must be **globally unique**. After applying, note the outputs
(`bucket_id`, `dynamodb_table_name`) and either:

1. Uncomment the `backend "s3" {}` block in `terraform/environments/<env>/terraform.tf`
   and fill in the values, **or**
2. Keep the partial block and pass values at init time with `-backend-config`
   (see the comment inside each `terraform.tf`):

```bash
terraform init \
  -backend-config="bucket=sentinel-tfstate-<account>-<region>" \
  -backend-config="key=dev/terraform.tfstate" \
  -backend-config="region=us-east-1" \
  -backend-config="dynamodb_table=sentinel-tf-lock" \
  -backend-config="encrypt=true"
```

> The bootstrap module's own local `terraform.tfstate` should be kept somewhere
> safe (it is intentionally not stored in the bucket it creates).

## Working with an environment

```bash
cd terraform/environments/dev     # or prod

# 1. Format (CI enforces this on the whole tree)
terraform fmt -recursive          # from terraform/

# 2. Syntax + provider init WITHOUT a backend (no state, no credits needed)
terraform init -backend=false     # add -backend-config=... to use remote state
terraform validate

# 3. Review the plan (needs AWS creds when using a real backend/data sources)
cp terraform.tfvars.example terraform.tfvars   # fill in; or use TF_VAR_*
terraform plan -out=tfplan

# 4. Apply (MANUAL — never done by CI)
terraform apply tfplan

# Tear down a throwaway environment
terraform destroy
```

Secrets (`database_url`, `session_secret`, `encryption_key`, `metrics_token`)
are declared `sensitive = true` and are best supplied via `TF_VAR_*` environment
variables rather than a checked-in `.tfvars` file.

### dev vs prod

| Setting | dev | prod |
| :--- | :--- | :--- |
| `instance_type` | `t3.micro` | `t3.small` |
| `log_retention_days` | 14 | 90 |
| `enable_rds_security_group` | false | true |
| `worker_concurrency` | 5 | 10 |
| Required secrets | have dev defaults | **no defaults (must be supplied)** |
| `worker_ssh_cidr` | `""` (none) | `""` (none) |

## CI

The `terraform` job in `.github/workflows/ci.yml` runs, per environment:

```bash
terraform fmt -check -recursive           # in terraform/
terraform init -backend=false             # in terraform/environments/<env>
terraform validate                        # in terraform/environments/<env>
```

`-backend=false` means CI never touches remote state or real credentials.
Checkov and TFLint additionally lint the Terraform in the `security` job.
