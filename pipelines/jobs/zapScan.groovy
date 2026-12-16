pipelineJob('ZapScan') {
  displayName("Zap Scan")
  description('')

  properties {
    disableConcurrentBuilds()

    pipelineTriggers {
      triggers {
        cron {
          spec('H 2 * * 0')
        }
      }
    }
  }

  logRotator {
    daysToKeep(90)
  }

  definition {
    cpsScm {
      scm {
        git {
          remote {
            url('https://github.com/Enterprise-CMCS/demos')
            credentials('demos-git-svc-account')
          }

          branches('zap-fix')
        }
      }

      scriptPath('pipelines/Jenkinsfile.zap')
      lightweight(true)
    }
  }

}
