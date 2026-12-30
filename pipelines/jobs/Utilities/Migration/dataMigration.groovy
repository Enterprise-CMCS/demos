pipelineJob('Utilities/migration/data-migration') {
  disabled(true)
  displayName("Data Migration")
  description("Pipeline for performing data migration tasks (deprecated)")

  definition {
    cpsScm {
      scm {
        git {
          remote {
            url('https://github.com/Enterprise-CMCS/demos')
            credentials('demos-git-svc-account')
          }

          branches('prod')
        }
      }

      scriptPath('pipelines/Jenkinsfile.data-migration')
      lightweight(true)
    }
  }
}
