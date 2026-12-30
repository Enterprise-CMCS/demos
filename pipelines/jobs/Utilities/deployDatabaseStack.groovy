pipelineJob('Utilities/deployDatabaseStack') {
  disabled(false)
  displayName("Deploy Database Stack")
  description("Run the database CDK stack to make standalone database resource updates")

  logRotator {
    numToKeep(10)
  }

  parameters {
    choiceParam {
      name('TARGET_ENVIRONMENT')
      description('Target environment for deployment')
      choices(['dev', 'test', 'impl', 'prod'])
    }
  }

  properties {
    disableConcurrentBuilds()
  }

  definition {
    cpsScm {
      scm {
        git {
          remote {
            url('https://github.com/Enterprise-CMCS/demos')
            credentials('demos-git-svc-account')
          }

          branches('main')
        }
      }

      scriptPath('pipelines/Jenkinsfile.cdk-database')
      lightweight(true)
    }
  }
}
