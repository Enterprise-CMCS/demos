pipelineJob('daily-deploy-to-test') {
  displayName("Daily TEST Deployment")
  description("")

  properties {
    pipelineTriggers {
      triggers {
        cron {
          spec('''TZ=America/New_York
H 5 * * *''')
        }
      }
    }
  }

  logRotator {
    numToKeep(7)
  }

  parameters {
    booleanParam('VALIDATE_STATE',true,'Validate that the main branch is in a successful state before deploying')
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

      scriptPath('pipelines/Jenkinsfile.test-deploy')
      lightweight(true)
    }
  }
}
