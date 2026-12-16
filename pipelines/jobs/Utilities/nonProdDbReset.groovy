pipelineJob('Utilities/NonProdDbReset') {
  disabled(false)
  displayName("Non-Prod DB Reset")
  description("Reset non-production databases")

  logRotator {
    daysToKeep(14)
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

      scriptPath('pipelines/Jenkinsfile.dbReset')
      lightweight(true)
    }
  }
}
