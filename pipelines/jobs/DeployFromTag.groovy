folder('Deploy_Tag') {
  displayName("Deploy from Tag")
  properties {
    organizationChildHealthMetricsProperty {
      templates {
        namedChildHealthMetric {
          childName('prod')
        }
      }
    }
  }
}

def deployments = [
  [name: 'dev', displayName: 'Deploy to DEV'],
  [name: 'test', displayName: 'Deploy to TEST'],
  [name: 'impl', displayName: 'Deploy to IMPL'],
  [name: 'prod', displayName: 'Deploy to PROD'],
]

deployments.each { deployment ->

pipelineJob("Deploy_Tag/${deployment.name}") {
  displayName("${deployment.displayName}")
  description("Pipeline for deploying to a tag to the ${deployment.name} environment")

  parameters {
    stringParam{
      name('RELEASE_TAG')
      defaultValue('')
      description('Release tag to deploy')
      trim(true)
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

      scriptPath('pipelines/Jenkinsfile.tag-deploy')
      lightweight(true)
    }
  }
}

}
