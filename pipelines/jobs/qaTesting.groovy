pipelineJob('QA-Testing') {
  displayName("QA Testing")
  description('Runs the automated Cucumber tests after a deployment to the TEST environment')
  
  parameters {
    choiceParam {
      name('TYPE')
      description('Type of tests to run')
      choices(['smoke', 'regression_ui', 'regression_api'])
    }
  }

  properties {
    pipelineTriggers {
      triggers {
        upstream {
          upstreamProjects('daily-deploy-to-test')
          threshold('SUCCESS')
        }
        parameterizedTimerTrigger {
          parameterizedSpecification('''TZ=America/New_York
H 6 * * 1 %TYPE=regression_ui''')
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
            url('https://github.com/Enterprise-CMCS/demos-qa-automation.git')
            credentials('demos-git-svc-account')
          }

          branches('main')

          extensions {
            cleanBeforeCheckout()
          }
        }
      }

      scriptPath('pipelines/test.Jenkinsfile')
      lightweight(true)
    }
  }
}
