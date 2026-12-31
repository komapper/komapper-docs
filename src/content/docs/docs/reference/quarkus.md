---
title: "Quarkus"
---

## Overview {#overview}

Komapper provides a [Quarkus](https://quarkus.io/) extension, `komapper-quarkus-jdbc`.
The extension creates `JdbcDatabase` beans from the datasources of Quarkus,
and makes Komapper take part in the transactions that Quarkus manages.

The extension requires Quarkus 4 and JRE 21 or later.
It supports JDBC only. There is no extension for R2DBC.

For the complete working code, see the
[quarkus-jdbc](https://github.com/komapper/komapper-examples/tree/main/quarkus-jdbc) project.

## Installation {#installation}

In a Quarkus project that uses Kotlin and Gradle,
add the extension, a Komapper [dialect](/docs/reference/dialect/), the JDBC driver extension of Quarkus,
and the annotation processor to the dependencies.
The following example is for PostgreSQL:

```kotlin
plugins {
    kotlin("jvm")
    kotlin("plugin.allopen")
    id("io.quarkus")
    id("com.google.devtools.ksp")
}

val quarkusVersion: String by project
val komapperVersion: String by project

dependencies {
    implementation(enforcedPlatform("io.quarkus:quarkus-bom:$quarkusVersion"))
    implementation("io.quarkus:quarkus-kotlin")
    implementation("io.quarkus:quarkus-jdbc-postgresql")
    implementation("org.komapper:komapper-quarkus-jdbc:$komapperVersion")
    implementation("org.komapper:komapper-dialect-postgresql-jdbc:$komapperVersion")
    ksp("org.komapper:komapper-processor:$komapperVersion")
}

allOpen {
    annotation("jakarta.ws.rs.Path")
    annotation("jakarta.enterprise.context.ApplicationScoped")
}
```

The `allOpen` block makes the bean classes open, because Quarkus creates proxies of them.

The modules `komapper-slf4j`, `komapper-datetime-jdbc`, and `komapper-template` are included in the extension,
so you do not need to declare them.

## Datasource {#datasource}

Configure the datasource in application.properties according to the Quarkus specification.
See [Configure data sources in Quarkus](https://quarkus.io/guides/datasource) for details.

```properties
quarkus.datasource.db-kind=postgresql
quarkus.datasource.username=quarkus_test
quarkus.datasource.password=quarkus_test
quarkus.datasource.jdbc.url=jdbc:postgresql://localhost/quarkus_test
```

The extension chooses the dialect from `db-kind`.
The supported kinds are `h2`, `mariadb`, `mysql`, `oracle`, `postgresql`, and `mssql`.

You can then inject a `JdbcDatabase` instance:

```kotlin
@ApplicationScoped
class MessageService(private val database: JdbcDatabase) {

    fun list(): List<Message> {
        val m = Meta.message
        return database.runQuery {
            QueryDsl.from(m).orderBy(m.id)
        }
    }
}
```

### Named datasources {#named-datasource}

If you define named datasources, the extension creates a `JdbcDatabase` bean for each of them:

```properties
quarkus.datasource.inventory.db-kind=postgresql
quarkus.datasource.inventory.jdbc.url=jdbc:postgresql://localhost/inventory
```

Specify the name with the `io.quarkus.agroal.DataSource` annotation to inject the bean:

```kotlin
@ApplicationScoped
class InventoryService(
    @DataSource("inventory") private val database: JdbcDatabase,
) {
    // ...
}
```

## Configuration properties {#configuration-properties}

The following properties set the default runtime options of the `JdbcDatabase` bean.
They can be overridden by the query options.

| Property | Description |
| --- | --- |
| `quarkus.komapper.batch-size` | Batch size for batch updates with INSERT, UPDATE, and DELETE. If it is not specified, `10` is used. |
| `quarkus.komapper.fetch-size` | Fetch size when a SELECT statement is issued. If it is not specified, the driver decides the size. |
| `quarkus.komapper.max-rows` | The maximum number of rows when a SELECT statement is issued. If it is not specified, the number is not limited. |
| `quarkus.komapper.query-timeout` | Query timeout in seconds. If it is not specified, there is no timeout. |

For a named datasource, put the name after `quarkus.komapper`:

```properties
quarkus.komapper.query-timeout=30
quarkus.komapper.inventory.batch-size=100
```

:::note
These properties are fixed at build time.
To change them, build the application again.
:::

## Customization {#customization}

To customize the `JdbcDatabase` beans, define your own bean of any of the following types.
It replaces the default one, and applies to all datasources:

- [`org.komapper.core.ClockProvider`](/docs/reference/database-config/#clockprovider)
- [`org.komapper.core.ExecutionOptions`](/docs/reference/database-config/#executionoptions)
- [`org.komapper.core.Logger`](/docs/reference/database-config/#logger)
- [`org.komapper.core.LoggerFacade`](/docs/reference/database-config/#loggerfacade)
- [`org.komapper.core.StatementInspector`](/docs/reference/database-config/#statementinspector)
- [`org.komapper.core.StatisticManager`](/docs/reference/database-config/#statisticmanager)
- `org.komapper.quarkus.jdbc.DataSourceResolver`: returns the `javax.sql.DataSource` for a datasource name

For example, the following class sets the clock and the default runtime options:

```kotlin
@Singleton
class KomapperBeans {

    @Produces
    @Singleton
    fun clockProvider(): ClockProvider = DefaultClockProvider(Clock.systemUTC())

    @Produces
    @Singleton
    fun executionOptions() = ExecutionOptions(batchSize = 50, suppressLogging = true)
}
```

If a value is set both in the `ExecutionOptions` bean and
in the [configuration properties](#configuration-properties), the configuration property is used.

## Transactions {#transaction}

Komapper uses the transaction manager of Quarkus. There are two ways to control transactions.

To control them declaratively, use the `jakarta.transaction.Transactional` annotation:

```kotlin
@ApplicationScoped
class MessageService(private val database: JdbcDatabase) {

    @Transactional
    fun add(text: String): Message {
        val m = Meta.message
        return database.runQuery {
            QueryDsl.insert(m).single(Message(text = text))
        }
    }
}
```

To control them programmatically, use the `withTransaction` function:

```kotlin
@ApplicationScoped
class MessageService(private val database: JdbcDatabase) {

    fun add(text: String): Message = database.withTransaction {
        val m = Meta.message
        database.runQuery {
            QueryDsl.insert(m).single(Message(text = text))
        }
    }
}
```

You can combine the two.
If a transaction is already active, `withTransaction` joins it by default.
See [Transaction](/docs/reference/transaction/) for the functions available in the `withTransaction` block.

:::caution
In Quarkus, the transaction properties passed to `withTransaction`,
such as `IsolationLevel` and `ReadOnly`, have no effect on the transaction.
To change the isolation level, set `quarkus.datasource.jdbc.transaction-isolation-level` for the datasource.
:::

## Logging {#logging}

The log messages of Komapper go to the logging system of Quarkus.
Set the level of the [log categories](/docs/reference/logging/#log-category) in application.properties.
For example, to output SQL statements:

```properties
quarkus.log.category."org.komapper.Sql".level=DEBUG
```

To output SQL statements with their arguments, set `min-level` as well,
because Quarkus removes the TRACE level at build time by default:

```properties
quarkus.log.category."org.komapper.SqlWithArgs".min-level=TRACE
quarkus.log.category."org.komapper.SqlWithArgs".level=TRACE
```

The `org.komapper.Transaction` category outputs nothing, because Quarkus manages the transactions.
