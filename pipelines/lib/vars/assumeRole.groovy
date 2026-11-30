def call(Map params) {

  def accountNumber = params.accountNumber
  def accountEnv = params.accountEnv

  if (!env.BASE_AWS_ROLE_ARN) {
    env.BASE_AWS_ROLE_ARN = env.AWS_ROLE_ARN
    env.BASE_AWS_WEB_IDENTITY_TOKEN_FILE = env.AWS_WEB_IDENTITY_TOKEN_FILE
  }

  if (!env.BASE_AWS_ROLE_ARN || !env.BASE_AWS_WEB_IDENTITY_TOKEN_FILE) {
    error("Base Jenkins AWS web-identity credentials are unavailable")
  }

  if (!accountNumber && !accountEnv) {
    error("Either accountNumber or accountEnv parameter is required")
  }
  if (!accountNumber) {
    def prodNonProd = accountEnv.toLowerCase().contains("prod") ? "PROD" : "NONPROD"
    accountNumber = env."DEMOS_AWS_${prodNonProd}_ACCOUNT_NUMBER"
  }

  def role = params.role ?: "arn:aws:iam::${accountNumber}:role/delegatedadmin/developer/jenkins-role"
  def containerName = params.containerName ?: 'aws-cli'

  container(containerName) {
    withEnv([
      "AWS_ROLE_ARN=${env.BASE_AWS_ROLE_ARN}",
      "AWS_WEB_IDENTITY_TOKEN_FILE=${env.BASE_AWS_WEB_IDENTITY_TOKEN_FILE}",
      "AWS_SHARED_CREDENTIALS_FILE=/dev/null"
    ]) {
    sh """
    aws sts assume-role --role-arn ${role} --role-session-name session > /tmp/role-creds.json
    cat > .aws-creds <<EOF
  [default]
  aws_access_key_id = \$(grep -o '"AccessKeyId": "[^"]*"' /tmp/role-creds.json | awk -F'"' '{print \$4}')
  aws_secret_access_key = \$(grep -o '"SecretAccessKey": "[^"]*"' /tmp/role-creds.json | awk -F'"' '{print \$4}')
  aws_session_token = \$(grep -o '"SessionToken": "[^"]*"' /tmp/role-creds.json | awk -F'"' '{print \$4}')
EOF
   
  cp -v .aws-creds "${env.WORKSPACE}/aws_credentials"
  """
  }
  sh "unset AWS_WEB_IDENTITY_TOKEN_FILE"
  
  env.AWS_WEB_IDENTITY_TOKEN_FILE=""
  env.AWS_SHARED_CREDENTIALS_FILE="${env.WORKSPACE}/aws_credentials"
  sh "echo \$AWS_SHARED_CREDENTIALS_FILE"
  }
}
