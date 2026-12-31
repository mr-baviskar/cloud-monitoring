# -----------------------------------------------------------------------------
# Worker module
#
# Provisions an always-on EC2 host for the Sentinel background worker:
#   - IAM role + instance profile (least privilege: CloudWatch Logs write,
#     plus optional ECR pull when an ECR registry is supplied).
#   - CloudWatch log group.
#   - Amazon Linux 2023 EC2 instance whose user_data installs Docker + the
#     Compose plugin, pulls the worker image and runs it with the
#     sentinel-worker environment (see templates/user_data.sh.tftpl).
#
# COST: t3.micro/t3.small EC2 + CloudWatch Logs ingestion/storage. See the
# terraform/README.md cost note. Nothing here is applied automatically.
# -----------------------------------------------------------------------------

data "aws_ami" "al2023" {
  most_recent = true
  owners      = ["amazon"]

  filter {
    name   = "name"
    values = ["al2023-ami-2023.*-x86_64"]
  }

  filter {
    name   = "architecture"
    values = ["x86_64"]
  }

  filter {
    name   = "root-device-type"
    values = ["ebs"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

locals {
  log_group_name = var.log_group_name != "" ? var.log_group_name : "/sentinel/${var.environment}/worker"

  # Rendered into /etc/sentinel/worker.env on the instance by the template.
  worker_env = {
    NODE_ENV                   = var.node_env
    APP_URL                    = var.app_url
    DATABASE_URL               = var.database_url
    SESSION_SECRET             = var.session_secret
    ENCRYPTION_KEY             = var.encryption_key
    PROMETHEUS_METRICS_TOKEN   = var.metrics_token
    WORKER_CONCURRENCY         = tostring(var.worker_concurrency)
    WORKER_POLL_INTERVAL_MS    = tostring(var.worker_poll_interval_ms)
    WORKER_METRICS_PORT        = tostring(var.worker_metrics_port)
    WORKER_REGION              = var.worker_region
    WORKER_ID                  = var.worker_id
    MONITOR_DEFAULT_TIMEOUT_MS = tostring(var.monitor_default_timeout_ms)
  }
}

# ---- IAM --------------------------------------------------------------------

data "aws_iam_policy_document" "ec2_assume_role" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "worker" {
  name               = "${var.name}-worker"
  description        = "Sentinel worker EC2 role."
  assume_role_policy = data.aws_iam_policy_document.ec2_assume_role.json

  tags = var.tags
}

data "aws_iam_policy_document" "worker_logs" {
  statement {
    sid    = "WriteContainerLogs"
    effect = "Allow"

    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents",
      "logs:DescribeLogStreams",
    ]

    resources = [
      aws_cloudwatch_log_group.worker.arn,
      "${aws_cloudwatch_log_group.worker.arn}:*",
    ]
  }
}

resource "aws_iam_role_policy" "worker_logs" {
  name   = "${var.name}-worker-logs"
  role   = aws_iam_role.worker.id
  policy = data.aws_iam_policy_document.worker_logs.json
}

# Optional ECR pull permissions, only when an ECR registry is configured.
data "aws_iam_policy_document" "worker_ecr" {
  count = var.ecr_registry != "" ? 1 : 0

  statement {
    sid       = "EcrAuth"
    effect    = "Allow"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    sid    = "EcrPullImage"
    effect = "Allow"

    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:GetDownloadUrlForLayer",
      "ecr:BatchGetImage",
    ]

    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "worker_ecr" {
  count = var.ecr_registry != "" ? 1 : 0

  name   = "${var.name}-worker-ecr"
  role   = aws_iam_role.worker.id
  policy = data.aws_iam_policy_document.worker_ecr[0].json
}

resource "aws_iam_instance_profile" "worker" {
  name = "${var.name}-worker"
  role = aws_iam_role.worker.name
  tags = var.tags
}

# ---- Logs -------------------------------------------------------------------

resource "aws_cloudwatch_log_group" "worker" {
  name              = local.log_group_name
  retention_in_days = var.log_retention_days

  tags = var.tags
}

# ---- Instance ---------------------------------------------------------------

resource "aws_instance" "worker" {
  ami                         = data.aws_ami.al2023.id
  instance_type               = var.instance_type
  subnet_id                   = var.subnet_id
  vpc_security_group_ids      = var.security_group_ids
  associate_public_ip_address = var.associate_public_ip
  iam_instance_profile        = aws_iam_instance_profile.worker.name
  key_name                    = var.key_name != "" ? var.key_name : null

  user_data = templatefile("${path.module}/templates/user_data.sh.tftpl", {
    aws_region      = var.aws_region
    image           = var.image
    ecr_registry    = var.ecr_registry
    environment     = var.environment
    log_group_name  = local.log_group_name
    compose_version = var.compose_version
    metrics_port    = var.worker_metrics_port
    worker_env      = local.worker_env
  })

  user_data_replace_on_change = true

  root_block_device {
    volume_size = var.root_volume_size
    volume_type = "gp3"
    encrypted   = true
  }

  tags = merge(var.tags, {
    Name = "${var.name}-worker"
  })

  depends_on = [aws_iam_role_policy.worker_logs]
}
