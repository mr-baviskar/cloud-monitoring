output "vpc_id" {
  description = "ID of the created VPC."
  value       = module.network.vpc_id
}

output "public_subnet_ids" {
  description = "IDs of the public subnets."
  value       = module.network.public_subnet_ids
}

output "worker_security_group_id" {
  description = "ID of the worker security group."
  value       = module.network.worker_security_group_id
}

output "rds_security_group_id" {
  description = "ID of the RDS security group (null when disabled)."
  value       = module.network.rds_security_group_id
}

output "worker_instance_id" {
  description = "ID of the worker EC2 instance."
  value       = module.worker.instance_id
}

output "worker_public_ip" {
  description = "Public IP of the worker."
  value       = module.worker.public_ip
}

output "worker_log_group_name" {
  description = "CloudWatch log group receiving worker logs."
  value       = module.worker.log_group_name
}
