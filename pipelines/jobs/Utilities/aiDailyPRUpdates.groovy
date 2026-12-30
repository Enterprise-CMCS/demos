pipelineJob('Utilities/bedrock-test') {
  disabled(false)
  displayName("Bedrock Daily PR Updates")
  description("")

  properties {
    pipelineTriggers {
      triggers {
        cron {
          spec('''TZ=America/New_York
0 10 * * 1-5''')
        }
      }
    }
  }

  logRotator {
    numToKeep(7)
  }

  definition {
    cpsScm {
      scm {
        git {
          remote {
            url('https://github.com/Enterprise-CMCS/demos')
            credentials('demos-git-svc-account')
          }

          branches('daily-pr-update')
        }
      }

      scriptPath('pipelines/Jenkinsfile.pr-reminder')
      lightweight(true)
    }
  }
}
