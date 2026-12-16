pipelineJob('Utilities/GithubCredExpiration') {
  disabled(false)
  displayName("Github Credential Expiration")
  description("Monitor Github credential expiration")

  logRotator {
    daysToKeep(14)
  }

  properties {
    pipelineTriggers {
      triggers {
        cron {
          spec('''TZ=America/New_York
H 10 * * *
          ''')
        }
      }
    }
  }

  definition {
    cpsScm {
      scm {
        git {
          remote {
            url('https://github.com/Enterprise-CMCS/demos')
            credentials('demos-git-svc-account')
          }

          branches('job-dsl')
        }
      }

      scriptPath('pipelines/Jenkinsfile.githubCredExpiration')
      lightweight(true)
    }
  }
}
