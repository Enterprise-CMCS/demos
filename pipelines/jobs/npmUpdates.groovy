pipelineJob('npm-updates') {
  displayName("Npm Updates")
  description("")

  properties {
    pipelineTriggers {
      triggers {
        cron {
          spec('''TZ=America/New_York
H 8 1,15 * *''')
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

      scriptPath('pipelines/Jenkinsfile.npm-updates')
      lightweight(true)
    }
  }
}
