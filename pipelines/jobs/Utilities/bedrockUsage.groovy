pipelineJob('Utilities/bedrock-usage') {
  disabled(false)
  displayName("Bedrock Usage")
  description("An automated job to monitor Bedrock usage and manage PR review status based on spend.")

  properties {
    pipelineTriggers {
      triggers {
        cron {
          spec('H * * * *')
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

          branches('main')
        }
      }

      scriptPath('pipelines/Jenkinsfile.bedrock-usage')
      lightweight(true)
    }
  }
}
