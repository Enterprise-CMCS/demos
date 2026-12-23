class PipelineDslHarness {
  Map params
  Map env = [
    WORKSPACE: '/workspace', BUILD_URL: 'https://jenkins.example/job/data-fix/42/',
    JIRA_BASE_URL: 'https://jira.example.test', AWS_ROLE_ARN: 'arn:aws:iam::123456789012:role/agent',
    AWS_WEB_IDENTITY_TOKEN_FILE: '/var/run/secrets/aws/token'
  ]
  List consoleLines = []
  List stageDefinitions = []
  List stageNames = []
  List shellCalls = []
  List withEnvCalls = []
  List checkouts = []
  List containerCalls = []
  List roleCalls = []
  List cleanups = []
  List options = []
  List parameters = []
  List fileChecks = []
  List runnerCalls = []
  List jiraCalls = []
  List credentialCalls = []
  List inputCalls = []
  List events = []
  List roleCredentialSources = []
  Map files = [:]
  Map pairFiles = [:]
  Map commitTimes = [:]
  String fixFolder
  String runnerResult
  int runnerStatus
  String applyResult
  String fixContents
  String jiraHistoryResponse
  List jiraIssueResponses
  int jiraIssueIndex = 0
  boolean runnerResultPresent
  Closure postAlways
  Script sourceScript
  def currentBuild

  PipelineDslHarness(Map configuration = [:]) {
    params = [
      ENVIRONMENT: configuration.environment ?: 'dev',
      FIX_FILE: configuration.fixFile ?: '20261118_DEMOS-1234_safe_fix.sql',
      APPLY: configuration.apply ?: false,
      SUBMITTER: configuration.submitter,
      CONFIRM_TARGET: configuration.confirmTarget
    ]
    fixFolder = configuration.fixFolder ?: ''
    def fixBaseName = params.FIX_FILE.toString().tokenize('/').last()
    runnerResult = configuration.runnerResult ?:
      groovy.json.JsonOutput.toJson([
        version: 1, environment: 'dev', filename: fixBaseName, mode: 'dry-run', outcome: 'rolled-back',
        rowsAffected: 2, guards: [], failurePhase: null, rollbackStatus: 'acknowledged', cleanupStatus: 'succeeded'
      ])
    runnerStatus = configuration.runnerStatus ?: 0
    applyResult = configuration.applyResult ?: groovy.json.JsonOutput.toJson([
      version: 1, environment: params.ENVIRONMENT, filename: fixBaseName, mode: 'apply', outcome: 'committed',
      rowsAffected: 2, guards: [], failurePhase: null, rollbackStatus: 'not-started', cleanupStatus: 'succeeded'
    ])
    fixContents = configuration.fixContents ?: """-- ticket: DEMOS-1234
-- author: Example Operator
-- data_owner: Example Owner
-- environments: dev,test
-- expected_rows: 2
-- source: reviewed source
-- runner: demosdfx
-- reverse: none
-- reverses: 20261118_DEMOS-1234_safe_fix.sql
"""
    pairFiles = configuration.pairFiles ?: [:]
    commitTimes = configuration.commitTimes ?: [:]
    jiraHistoryResponse = configuration.jiraHistoryResponse ?: groovy.json.JsonOutput.toJson([
      startAt: 0, total: 1,
      histories: [[created: '2026-11-18T18:00:00.000+0000', items: [[field: 'status', toString: 'Approved']]]]
    ])
    jiraIssueResponses = configuration.jiraIssueResponses ?: [
      groovy.json.JsonOutput.toJson([fields: [status: [name: 'Approved']]]),
      groovy.json.JsonOutput.toJson([fields: [status: [name: 'Approved']]])
    ]
    runnerResultPresent = configuration.containsKey('runnerResultPresent') ? configuration.runnerResultPresent : true
    currentBuild = new PipelineBuildContext(configuration.containsKey('initiator') ? configuration.initiator : 'alice')
  }

  private String primaryFixRelativePath() {
    def raw = params.FIX_FILE.toString()
    if (raw.contains('/')) {
      return raw
    }
    return fixFolder ? "${fixFolder}/${raw}" : raw
  }

  private def runBlock(Closure block) {
    def delegated = block.rehydrate(this, block.owner, block.thisObject)
    delegated.resolveStrategy = Closure.DELEGATE_FIRST
    return delegated.call()
  }

  def execute(Closure pipelineBlock) {
    runBlock(pipelineBlock)
    Throwable stageFailure
    try {
      stageDefinitions.each { definition ->
        stageNames << definition.name
        runBlock(definition.body)
      }
    } catch (Throwable failure) {
      stageFailure = failure
    } finally {
      if (postAlways != null) {
        runBlock(postAlways)
      }
    }
    if (stageFailure != null) {
      throw stageFailure
    }
  }

  def agent(Closure body) { runBlock(body) }
  def kubernetes(Closure body) { runBlock(body) }
  def yaml(Object ignored) {}
  def podSpec(Object... containers) { "fake pod for ${containers.size()} containers" }
  def options(Closure body) { runBlock(body) }
  def disableConcurrentBuilds(Map value) { options << [disableConcurrentBuilds: value] }
  def disableRestartFromStage() { options << [disableRestartFromStage: true] }
  def skipDefaultCheckout(boolean value) { options << [skipDefaultCheckout: value] }
  def parameters(Closure body) { runBlock(body) }
  def choice(Map value) { parameters << value }
  def string(Map value) {
    parameters << value
    return value
  }
  def booleanParam(Map value) { parameters << value }
  def environment(Closure body) { runBlock(body) }
  def stages(Closure body) { runBlock(body) }
  def stage(String name, Closure body) { stageDefinitions << [name: name, body: body] }
  def steps(Closure body) { runBlock(body) }
  def script(Closure body) { runBlock(body) }
  def post(Closure body) { runBlock(body) }
  def always(Closure body) { postAlways = body }

  def checkout(Map value) { checkouts << value }
  def deleteDir() { cleanups << 'deleteDir' }
  def cleanWs(Map value) { cleanups << value }
  def error(String message) { throw new RuntimeException(message) }
  def echo(String message) { consoleLines << message }
  def assumeRole(Map value) {
    roleCalls << value
    roleCredentialSources << [roleArn: env.AWS_ROLE_ARN, tokenFile: env.AWS_WEB_IDENTITY_TOKEN_FILE]
    events << "assumeRole:${value.accountEnv}".toString()
    env.AWS_WEB_IDENTITY_TOKEN_FILE = ''
    env.AWS_SHARED_CREDENTIALS_FILE = "${env.WORKSPACE}/aws_credentials"
  }
  def jiraComment(Map value) {
    jiraCalls << value
  }

  def withCredentials(List bindings, Closure body) {
    credentialCalls << bindings
    def previous = env.JIRA_API_TOKEN
    env.JIRA_API_TOKEN = 'synthetic-jira-token'
    try {
      return body.call()
    } finally {
      if (previous == null) {
        env.remove('JIRA_API_TOKEN')
      } else {
        env.JIRA_API_TOKEN = previous
      }
    }
  }

  def input(Map arguments) {
    inputCalls << arguments
    events << 'input'
    def fixBaseName = params.FIX_FILE.toString().tokenize('/').last()
    return [
      APPROVED_BY: arguments.submitterParameter == 'APPROVED_BY' ? (params.SUBMITTER != null ? params.SUBMITTER : 'reviewer') : null,
      CONFIRM_TARGET: params.CONFIRM_TARGET != null ? params.CONFIRM_TARGET : "${params.ENVIRONMENT}/${fixBaseName}"
    ]
  }

  def dirCon(String directory, String container, Closure body) {
    containerCalls << [directory: directory, container: container]
    runBlock(body)
  }

  def withEnv(List<String> values, Closure body) {
    withEnvCalls << values
    def previous = [:]
    values.each { assignment ->
      def parts = assignment.split('=', 2)
      previous[parts[0]] = env.containsKey(parts[0]) ? env[parts[0]] : null
      env[parts[0]] = parts[1]
    }
    try {
      runBlock(body)
    } finally {
      previous.each { key, value ->
        if (value == null) {
          env.remove(key)
        } else {
          env[key] = value
        }
      }
    }
  }

  def sh(String command) {
    shellCalls << [command: command]
    return 0
  }

  def sh(Map arguments) {
    shellCalls << arguments
    if (arguments.label == 'Resolve data-fix subfolder path') {
      def requested = env.DATA_FIX_FILENAME?.toString()
      def rel = primaryFixRelativePath()
      if (rel.contains('/') && rel.endsWith("/${requested}")) {
        return "server/src/data_fixes/${rel}\n"
      }
      return ''
    }
    if (arguments.label == 'Read data-fix commit timestamp') {
      def path = arguments.script =~ /server\/src\/data_fixes\/([^']+)/
      return commitTimes[path.find() ? path[0][1] : ''] ?: '2026-11-18T16:00:00+0000'
    }
    if (arguments.label == 'Read Jira data-fix approval') {
      def path = env.DATA_FIX_JIRA_PATH.toString()
      events << "jira:${path.contains('/changelog?') ? 'history' : 'issue'}".toString()
      if (path.contains('/changelog?')) {
        return jiraHistoryResponse
      }
      def response = jiraIssueResponses[Math.min(jiraIssueIndex, jiraIssueResponses.size() - 1)]
      jiraIssueIndex++
      return response
    }
    if (arguments.returnStdout == true) {
      return '0123456789012345678901234567890123456789\n'
    }
    if (arguments.label in ['Run data-fix dry run', 'Run data-fix apply']) {
      runnerCalls << arguments
      events << arguments.label
      def isApply = arguments.label == 'Run data-fix apply'
      if (runnerResultPresent) {
        files['.data-fix-result.json'] = isApply ? applyResult : runnerResult
      }
      return isApply ? 0 : runnerStatus
    }
    return 0
  }

  def fileExists(String path) {
    fileChecks << path
    if (path.startsWith('server/src/data_fixes/')) {
      def relative = path.substring('server/src/data_fixes/'.length())
      return relative == primaryFixRelativePath() || pairFiles.containsKey(relative)
    }
    return files.containsKey(path)
  }

  def readFile(Map arguments) {
    if (arguments.file == "server/src/data_fixes/${primaryFixRelativePath()}") {
      return fixContents
    }
    def pairName = arguments.file.startsWith('server/src/data_fixes/') ? arguments.file.substring('server/src/data_fixes/'.length()) : null
    if (pairName != null && pairFiles.containsKey(pairName)) {
      return pairFiles[pairName]
    }
    return files[arguments.file]
  }

  def summarizeDataFixResult(String contents, String environment, String fileName, String mode, int exitStatus) {
    return sourceScript.invokeMethod('summarizeDataFixResult', [contents, environment, fileName, mode, exitStatus] as Object[])
  }

  def reportDataFixSummary(Map summary, int exitStatus) {
    return sourceScript.invokeMethod('reportDataFixSummary', [summary, exitStatus] as Object[])
  }

  def propertyMissing(String name) { env[name] }
  void propertyMissing(String name, Object value) { env[name] = value }
}

class PipelineBuildContext {
  String description
  List causes

  PipelineBuildContext(String initiator) {
    causes = initiator ? [[userId: initiator]] : []
  }

  List getBuildCauses(String ignored) { causes }
}

def check = { boolean condition, String message ->
  if (!condition) {
    throw new AssertionError(message)
  }
}
def test = { String name, Closure body ->
  body.call()
  println "PASS ${name}"
}
def resultJson = { Map overrides = [:] ->
  groovy.json.JsonOutput.toJson([
    version: 1, environment: 'dev', filename: '20261118_DEMOS-1234_safe_fix.sql', mode: 'dry-run',
    outcome: 'rolled-back', rowsAffected: 2, guards: [], failurePhase: null,
    rollbackStatus: 'acknowledged', cleanupStatus: 'succeeded'
  ] + overrides)
}
def protectedFixFile = '20261118_DEMOS-1234_safe_fix.sql'
def protectedReverseFile = '20261119_DEMOS-1234_safe_fix_reverse.sql'
def protectedFixContents = """-- ticket: DEMOS-1234
-- author: Example Operator
-- data_owner: Example Owner
-- environments: impl,prod
-- expected_rows: 2
-- source: reviewed source
-- runner: demosdfx
-- reverse: ${protectedReverseFile}
"""
def protectedReverseContents = """-- ticket: DEMOS-1234
-- author: Example Operator
-- data_owner: Example Owner
-- environments: impl,prod
-- expected_rows: 2
-- source: reviewed reversal
-- runner: demosdfx
-- reverse: none
-- reverses: ${protectedFixFile}
"""
def protectedConfiguration = { Map overrides = [:] ->
  def environment = overrides.environment ?: 'impl'
  [
    environment: environment,
    apply: true,
    fixFile: protectedFixFile,
    fixContents: protectedFixContents,
    pairFiles: [(protectedReverseFile): protectedReverseContents],
    commitTimes: [
      (protectedFixFile): '2026-11-18T16:00:00.000+0000',
      (protectedReverseFile): '2026-11-18T17:00:00+00:00'
    ],
    runnerResult: resultJson([environment: environment, filename: protectedFixFile]),
    applyResult: resultJson([
      environment: environment, filename: protectedFixFile, mode: 'apply',
      outcome: 'committed', rollbackStatus: 'not-started'
    ])
  ] + overrides
}
def runPipeline = { Map configuration = [:] ->
  def harness = new PipelineDslHarness(configuration)
  def pipelineBinding = new Binding([
    pipeline: { Closure body -> harness.execute(body) },
    params: harness.params,
    env: harness.env,
    currentBuild: harness.currentBuild,
    echo: { String message -> harness.echo(message) },
    error: { String message -> harness.error(message) },
    jiraComment: { Map arguments -> harness.jiraComment(arguments) },
    fileExists: { String path -> harness.fileExists(path) },
    readFile: { Map arguments -> harness.readFile(arguments) },
    sh: { Map arguments -> harness.sh(arguments) },
    withEnv: { List values, Closure body -> harness.withEnv(values, body) },
    withCredentials: { List values, Closure body -> harness.withCredentials(values, body) },
    string: { Map arguments -> arguments },
    input: { Map arguments -> harness.input(arguments) },
    assumeRole: { Map arguments -> harness.assumeRole(arguments) }
  ])
  def script = new GroovyShell(pipelineBinding).parse(new File('pipelines/Jenkinsfile.dataFix'))
  harness.sourceScript = script
  Throwable failure
  try {
    script.run()
  } catch (Throwable thrown) {
    failure = thrown
  }
  return [harness: harness, failure: failure]
}

test('pipeline rejects non-dev and apply requests before resource access') {
  [
    [environment: 'qa', message: 'requires a supported target environment'],
    [apply: true, initiator: null, message: 'authenticated Jenkins user is required'],
    [fixFile: '../20261118_DEMOS-1234_safe_fix.sql', message: 'FIX_FILE must match']
  ].each { scenario ->
    def result = runPipeline(scenario)
    check(result.failure != null && result.failure.message.contains(scenario.message), 'unsafe parameters were not rejected')
    check(result.harness.checkouts.isEmpty() && result.harness.roleCalls.isEmpty(), 'resource access happened before rejection')
    check(result.harness.shellCalls.isEmpty(), 'a shell command ran before parameter rejection')
    check(result.harness.cleanups.contains([deleteDirs: true]), 'workspace was not cleaned after rejection')
  }
}

test('pipeline runs from full-history main and reports the runner-owned rollback') {
  def fixFile = '20261118_DEMOS-1234_safe_fix.sql'
  def result = runPipeline([fixFile: fixFile])
  def harness = result.harness
  check(result.failure == null, "valid dry run failed: ${result.failure?.message}")
  check(harness.stageNames == ['Checkout main', 'Assume role', 'Dry run', 'Apply and audit'], 'unexpected pipeline stage order')
  check(harness.checkouts.size() == 1 && harness.checkouts[0].branches == [[name: '*/main']], 'checkout was not pinned to main')
  def cloneOption = harness.checkouts[0].extensions.find { it.$class == 'CloneOption' }
  check(cloneOption != null && cloneOption.shallow == false && cloneOption.depth == 0, 'checkout did not request full history')
  check(harness.fileChecks.any { it.toString() == "server/src/data_fixes/${fixFile}" }, 'selected fix was not checked in the main checkout')
  check(harness.roleCalls == [[accountEnv: 'dev']], 'dev role was not assumed exactly once')
  check(harness.containerCalls == [
    [directory: 'data/data-fix-runner', container: 'node'],
    [directory: 'data/data-fix-runner', container: 'node']
  ], 'install and runner did not stay in the data/data-fix-runner node container')

  def runnerCall = harness.shellCalls.find { it instanceof Map && it.label == 'Run data-fix dry run' }
  check(runnerCall != null && runnerCall.returnStatus == true, 'runner exit status was not captured')
  check(runnerCall.script.contains('set +x') && runnerCall.script.contains('rm -f -- "$result"'), 'prior result was not cleared with tracing disabled')
  check(runnerCall.script.contains('> /dev/null 2>&1') && runnerCall.script.contains('runner_status=$?'), 'runner output was exposed or its status was masked')
  check(runnerCall.script.contains('npx tsx src/index.ts run "$DATA_FIX_ENVIRONMENT" "$DATA_FIX_FILENAME"'), 'runner arguments are not quoted')
  check(harness.withEnvCalls.flatten().any { it.toString() == 'DATA_FIX_RESULT_FILE=/workspace/.data-fix-result.json' }, 'private result path was not passed to the runner')
  check(harness.consoleLines == ['Dry run rolled back successfully; aggregate rows affected: 2'], 'safe rollback summary was incorrect')
  check(harness.cleanups.contains([deleteDirs: true]), 'workspace cleanup did not run after success')
  check(harness.env.CHECKOUT_COMMIT == '0123456789012345678901234567890123456789', 'main checkout SHA was not recorded')
  check(harness.parameters.find { it.name == 'ENVIRONMENT' }.choices == ['dev', 'test', 'impl', 'prod'], 'job exposes an unsupported environment')
  check(harness.parameters.find { it.name == 'APPLY' }.defaultValue == false, 'apply is not disabled by default')
  check(harness.jiraCalls.isEmpty(), 'dry run unexpectedly posted a Jira comment')
  check(harness.options.contains([skipDefaultCheckout: true]) && harness.options.contains([disableConcurrentBuilds: [abortPrevious: false]]) &&
    harness.options.contains([disableRestartFromStage: true]), 'pipeline checkout, concurrency, or restart options changed')
}

test('pipeline rejects unusable or failed dry-run results and always cleans up') {
  [
    [configuration: [runnerResultPresent: false], message: 'runner result is missing'],
    [configuration: [runnerResult: resultJson([outcome: 'no-op', rowsAffected: 0, rollbackStatus: 'not-started'])], message: 'malformed or contradictory'],
    [configuration: [runnerStatus: 1], message: 'runner exited with status 1']
  ].each { scenario ->
    def result = runPipeline(scenario.configuration)
    check(result.failure != null && result.failure.message.contains('Data-fix dry run failed'), 'unusable result did not fail the job')
    check(result.harness.consoleLines.any { it.contains(scenario.message) }, 'unusable result did not produce its fixed diagnostic')
    check(!result.harness.consoleLines.any { it.contains('rolled back successfully') }, 'unusable result was reported as success')
    check(result.harness.cleanups.contains([deleteDirs: true]), 'workspace cleanup did not run after unusable result')
  }
}

test('pipeline applies the same main checkout and audits the authenticated dev/test operator') {
  def result = runPipeline([
    environment: 'test', apply: true,
    runnerResult: resultJson([environment: 'test']),
    applyResult: resultJson([environment: 'test', mode: 'apply', outcome: 'committed', rollbackStatus: 'not-started'])
  ])
  def harness = result.harness
  check(result.failure == null, "valid apply failed: ${result.failure?.message}")
  check(harness.runnerCalls*.label == ['Run data-fix dry run', 'Run data-fix apply'], 'dry run and apply were not each invoked once')
  check(harness.checkouts.size() == 1 && harness.env.CHECKOUT_COMMIT == '0123456789012345678901234567890123456789', 'apply did not reuse the main checkout')
  check(harness.jiraCalls.size() == 1, 'successful apply did not create exactly one Jira audit')
  def audit = harness.jiraCalls[0]
  check(audit.ticket == 'DEMOS-1234', 'audit ticket was not read from the accepted SQL header')
  check(audit.content.contains('committed') && audit.content.contains('Aggregate rows affected: 2'), 'commit outcome or aggregate count was omitted from the audit')
  check(audit.content.contains('Target: test/') && audit.content.contains('Applied by: alice') && audit.content.contains('Approved by: alice'), 'target or authenticated initiator attribution was incorrect')
  check(audit.content.contains('https://jenkins.example/job/data-fix/42/') && audit.content.contains('Data-owner approval verified: no'), 'build link or owner-approval status was omitted')
  check(harness.withEnvCalls.flatten().any { it.toString() == 'GIT_COMMIT=0123456789012345678901234567890123456789' }, 'runner did not receive the accepted checkout SHA')
  check(harness.withEnvCalls.flatten().any { it.toString() == 'APPROVED_BY=alice' } &&
    harness.withEnvCalls.flatten().any { it.toString() == 'APPLIED_BY=alice' }, 'runner attribution was not passed')
  check(harness.roleCalls == [[accountEnv: 'test']], 'apply used the wrong AWS environment role')
  check(harness.cleanups.contains([deleteDirs: true]), 'workspace cleanup did not run after apply')
}

test('protected apply resolves 1-level subfolder pairs and rechecks fresh approval after confirmation and role refresh') {
  def folder = '20261118_DEMOS-1234_safe_fix'
  def result = runPipeline(protectedConfiguration([
    fixFolder: folder,
    pairFiles: [("${folder}/${protectedReverseFile}".toString()): protectedReverseContents],
    commitTimes: [
      ("${folder}/${protectedFixFile}".toString()): '2026-11-18T16:00:00.000+0000',
      ("${folder}/${protectedReverseFile}".toString()): '2026-11-18T17:00:00+00:00'
    ]
  ]))
  def harness = result.harness
  check(result.failure == null, "valid protected apply failed: ${result.failure?.message}")
  check(harness.runnerCalls*.label == ['Run data-fix dry run', 'Run data-fix apply'], 'protected apply did not require the preceding dry run')
  check(harness.shellCalls.any { it instanceof Map && it.label == 'Resolve data-fix subfolder path' }, 'subfolder lookup did not run for bare filename')
  check(harness.fileChecks.any { it.toString() == "server/src/data_fixes/${folder}/${protectedReverseFile}" }, 'paired reverse file was not checked in the same subfolder')
  check(harness.inputCalls.size() == 1 && harness.inputCalls[0].submitter == 'database_approvers' &&
    harness.inputCalls[0].submitterParameter == 'APPROVED_BY', 'protected confirmation was not restricted to database_approvers')
  check(harness.inputCalls[0].parameters[0].trim == false, 'protected target confirmation silently normalized input')
  def inputIndex = harness.events.indexOf('input')
  def refreshedRoleIndex = harness.events.lastIndexOf('assumeRole:impl')
  def finalJiraCheckIndex = harness.events.lastIndexOf('jira:issue')
  def applyIndex = harness.events.lastIndexOf('Run data-fix apply')
  check(inputIndex < refreshedRoleIndex && refreshedRoleIndex < finalJiraCheckIndex && finalJiraCheckIndex < applyIndex,
    "credential refresh, final Jira check, and apply were out of order: ${harness.events}")
  check(harness.roleCredentialSources.size() == 2 &&
    harness.roleCredentialSources[1].tokenFile == '/var/run/secrets/aws/token', 'role refresh did not restore the agent web-identity source')
  check(harness.jiraIssueIndex == 2 && harness.credentialCalls.size() == 4, 'Jira status and complete history were not checked twice')
  check(harness.jiraCalls.size() == 1 && harness.jiraCalls[0].content.contains("Target: impl/${protectedFixFile}") &&
    harness.jiraCalls[0].content.contains('Applied by: alice') &&
    harness.jiraCalls[0].content.contains('Approved by: reviewer') &&
    harness.jiraCalls[0].content.contains('Data-owner approval verified: yes'), 'protected audit attribution or approval status was incorrect')
  check(harness.withEnvCalls.flatten().any { it.toString() == 'APPROVED_BY=reviewer' }, 'protected approver was not passed to the runner')
  check(harness.cleanups.contains([deleteDirs: true]), 'workspace cleanup did not run after protected apply')
}

test('protected apply denies stale pair approval, wrong target, revoked approval, and mismatched ticket header') {
  def staleHistory = groovy.json.JsonOutput.toJson([
    startAt: 0, total: 1,
    histories: [[created: '2026-11-18T17:00:00+0000', items: [[field: 'status', toString: 'Approved']]]]
  ])
  def revokedStatus = groovy.json.JsonOutput.toJson([fields: [status: [name: 'In Progress']]])
  [
    [configuration: protectedConfiguration([jiraHistoryResponse: staleHistory]), message: 'newer than both linked SQL files', inputCount: 0],
    [configuration: protectedConfiguration([confirmTarget: 'prod/20261118_DEMOS-1234_safe_fix.sql']), message: 'Protected target confirmation did not match', inputCount: 1],
    [configuration: protectedConfiguration([jiraIssueResponses: [
      groovy.json.JsonOutput.toJson([fields: [status: [name: 'Approved']]]), revokedStatus
    ]]), message: 'requires current Jira approval', inputCount: 1],
    [configuration: [apply: true, fixContents: protectedFixContents.replace('ticket: DEMOS-1234', 'ticket: DEMOS-5678')], message: 'valid Jira ticket header', inputCount: 0]
  ].each { scenario ->
    def result = runPipeline(scenario.configuration)
    check(result.failure != null && result.failure.message.contains(scenario.message), 'protected approval denial was not fail-closed')
    check(result.harness.runnerCalls*.label == ['Run data-fix dry run'], 'apply ran despite a protected approval denial')
    check(result.harness.inputCalls.size() == scenario.inputCount, 'protected confirmation ran at the wrong approval state')
    check(result.harness.jiraCalls.isEmpty(), 'a denied protected apply was audited as an attempted write')
    check(result.harness.cleanups.contains([deleteDirs: true]), 'workspace cleanup did not run after protected denial')
  }
}

test('guard warnings are echoed in dry-run, audited on apply, and invalid guards fail closed') {
  def guardEntry = [
    code: 'empty_parent_insert', table: 'demos_app.application_date', target: 'application_id', count: 2
  ]
  def dryRunWithGuard = runPipeline([
    runnerResult: resultJson([guards: [guardEntry]])
  ])
  check(dryRunWithGuard.failure == null, "dry run with valid guard failed: ${dryRunWithGuard.failure?.message}")
  check(dryRunWithGuard.harness.consoleLines.any {
    it.contains('Guard warning: empty_parent_insert:demos_app.application_date(application_id)=2')
  }, 'dry run did not echo guard warning')

  def applyWithGuard = runPipeline([
    environment: 'test', apply: true,
    runnerResult: resultJson([environment: 'test', guards: [guardEntry]]),
    applyResult: resultJson([environment: 'test', mode: 'apply', outcome: 'committed', rollbackStatus: 'not-started', guards: [guardEntry]])
  ])
  check(applyWithGuard.failure == null, "apply with valid guard failed: ${applyWithGuard.failure?.message}")
  check(applyWithGuard.harness.jiraCalls[0].content.contains(
    'Guards acknowledged: empty_parent_insert:demos_app.application_date(application_id)=2'
  ), 'audit comment did not include acknowledged guards')

  def blockedApply = runPipeline([
    environment: 'test', apply: true,
    runnerResult: resultJson([environment: 'test', guards: [guardEntry]]),
    applyResult: resultJson([
      environment: 'test', mode: 'apply', outcome: 'failed',
      failurePhase: 'guard check', rollbackStatus: 'acknowledged', guards: [guardEntry]
    ]),
    runnerStatus: 1
  ])
  check(blockedApply.failure != null, 'guard-blocked apply did not fail')

  [
    [guards: 'not-a-list'],
    [guards: [[code: 'bad_code', table: 'demos_app.application_date', target: 'application_id', count: 1]]],
    [guards: [[code: 'empty_parent_insert', table: 'public.application_date', target: 'application_id', count: 1]]],
    [guards: [[code: 'empty_parent_insert', table: 'demos_app.application_date', target: 'application_id', count: 0]]],
    [guards: [[code: 'empty_parent_insert', table: 'demos_app.application_date', target: 'application_id', count: 1, extra: true]]]
  ].each { bad ->
    def invalid = runPipeline([runnerResult: resultJson(bad)])
    check(invalid.failure != null && invalid.harness.consoleLines.any { it.contains('malformed or contradictory') },
      "invalid guards payload was accepted: ${bad}")
  }
}

println 'All data-fix pipeline tests passed.'
