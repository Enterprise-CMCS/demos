pipelineJob('Utilities/migration/s3-csv') {
  disabled(true)
  displayName("Generate S3 Manifest CSV")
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

      scriptPath('pipelines/Jenkinsfile.data-migration-s3-list')
      lightweight(true)
    }
  }
}
