multibranchPipelineJob('Deploy') {
  description('Demonstration Evaluation and Management Oversight System')

  properties {
    organizationChildHealthMetricsProperty {
      templates {
        jobStatusHealthMetric {
          success(true)
          failure(true)
          unstable(true)
          unbuilt(false)
          countVirginJobs(false)
        }
        worstChildHealthMetric {
          recursive(true)
        }
        averageChildHealthMetric()
        projectEnabledHealthMetric()
      }
    }
  }

  branchSources {
    branchSource {
      source {
        github {
          id('demos-deploy')
          apiUri('https://api.github.com')
          credentialsId('demos-git-svc-account')
          repoOwner('Enterprise-CMCS')
          repository('demos')
          repositoryUrl('https://github.com/Enterprise-CMCS/demos')
          configuredByUrl(false)

          traits {
            gitHubBranchDiscovery {
              strategyId(3)
            }
            headWildcardFilter {
              includes('main')
              excludes('')
            }
          }
        }
      }

      strategy {
        allBranchesSame {
          props {
            suppressAutomaticTriggering {
              triggeredBranchesRegex('.*')
              strategy('INDEXING')
            }
          }
        }
      }
    }
  }

  orphanedItemStrategy {
    discardOldItems {
      daysToKeep(-1)
      numToKeep(-1)
    }
  }

  icon {
    metadataActionFolderIcon()
  }

  triggers {
    periodicFolderTrigger {
      interval('60m')
    }
  }

  factory {
    workflowBranchProjectFactory {
      scriptPath('pipelines/Jenkinsfile.deploy')
    }
  }
}
