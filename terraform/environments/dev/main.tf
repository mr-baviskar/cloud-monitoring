locals {
  common_tags = merge(
    {
      Project     = var.project
      Environment = var.environment
      ManagedBy   = "terraform"
    },
    var.tags,
  )
}

module "network" {
  source = "../../modules/network"

  name                      = "${var.project}-${var.environment}"
  vpc_cidr                  = var.vpc_cidr
  availability_zones        = var.availability_zones
  public_subnet_cidrs       = var.public_subnet_cidrs
  worker_ssh_cidr           = var.worker_ssh_cidr
  enable_rds_security_group = var.enable_rds_security_group
  rds_port                  = var.rds_port
  tags                      = local.common_tags
}

module "worker" {
  source = "../../modules/worker"

  name                       = "${var.project}-${var.environment}"
  environment                = var.environment
  aws_region                 = var.aws_region
  image                      = var.worker_image
  ecr_registry               = var.ecr_registry
  instance_type              = var.instance_type
  subnet_id                  = module.network.public_subnet_ids[0]
  security_group_ids         = [module.network.worker_security_group_id]
  key_name                   = var.key_name
  associate_public_ip        = true
  root_volume_size           = var.root_volume_size
  log_retention_days         = var.log_retention_days
  compose_version            = var.compose_version
  node_env                   = "production"
  app_url                    = var.app_url
  worker_concurrency         = var.worker_concurrency
  worker_poll_interval_ms    = var.worker_poll_interval_ms
  worker_metrics_port        = var.worker_metrics_port
  worker_region              = var.worker_region
  worker_id                  = var.worker_id
  monitor_default_timeout_ms = var.monitor_default_timeout_ms
  database_url               = var.database_url
  session_secret             = var.session_secret
  encryption_key             = var.encryption_key
  metrics_token              = var.metrics_token
  tags                       = local.common_tags
}
