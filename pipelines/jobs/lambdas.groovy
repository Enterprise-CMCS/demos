multibranchPipelineJob('Lambdas') {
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
          id('demos-lambdas')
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
            gitHubPullRequestDiscovery {
              strategyId(1)
            }
            gitHubTagDiscovery()
            headWildcardFilter {
              includes('main impl test prod PR-* gh-readonly-queue/* v*')
              excludes('')
            }
            gitHubIgnoreDraftPullRequestFilter()
            cloneOption {
              extension {
                shallow(true)
                noTags(true)
                reference('')
                timeout(10)
                depth(5)
                honorRefspec(false)
              }
            }
            cloudBeesSCMReporting {
              handlers {
                stage {
                  verbosity {
                    failedAndFixed()
                  }
                }
              }
            }
          }
        }
      }

      strategy {
        allBranchesSame {
          props {
            suppressAutomaticTriggering {
              triggeredBranchesRegex('PR-\\d+|gh-readonly-queue/.*|v\\d+\\.\\d+\\.\\d+(?:-rc\\.\\d+)?')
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
      scriptPath('pipelines/Jenkinsfile.lambdas')
    }
  }
}
