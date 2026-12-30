pipelineJob('Utilities/CloudwatchLogRetention') {
  disabled(false)
  displayName("Cloudwatch Log Retention")
  description("")

  properties {
    pipelineTriggers {
      triggers {
        cron {
          spec('H 4 * * *')
        }
      }
    }
  }

  logRotator {
    numToKeep(10)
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

      scriptPath('pipelines/Jenkinsfile.cloudwatchRetention')
      lightweight(true)
    }
  }
}
