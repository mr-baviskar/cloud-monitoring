output "vpc_id" {
  description = "ID of the created VPC."
  value       = aws_vpc.this.id
}

output "vpc_cidr_block" {
  description = "CIDR block of the created VPC."
  value       = aws_vpc.this.cidr_block
}

output "internet_gateway_id" {
  description = "ID of the Internet Gateway."
  value       = aws_internet_gateway.this.id
}

output "public_subnet_ids" {
  description = "IDs of the public subnets, ordered as the input CIDR list."
  value       = aws_subnet.public[*].id
}

output "public_subnet_cidrs" {
  description = "CIDR blocks of the public subnets."
  value       = aws_subnet.public[*].cidr_block
}

output "worker_security_group_id" {
  description = "ID of the worker security group."
  value       = aws_security_group.worker.id
}

output "rds_security_group_id" {
  description = "ID of the RDS security group (null when disabled)."
  value       = try(aws_security_group.rds[0].id, null)
}
