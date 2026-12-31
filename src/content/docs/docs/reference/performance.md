---
title: "Performance"
description: "How to make database access with Komapper faster"
---

## Overview {#overview}

This page describes what to check when database access is slow.
The examples use the entity classes in [Recipes](/docs/recipes/#overview).

## Use a connection pool {#connection-pool}

If you create a `JdbcDatabase` from a URL, Komapper opens a new connection for each transaction,
and for each query outside a transaction.
This is fine for trying things out. In production, use a connection pool.

With JDBC, pass the `DataSource` of the pool.
The following example uses [HikariCP](https://github.com/brettwooldridge/HikariCP):

```kotlin
val dataSource = HikariDataSource(
    HikariConfig().apply {
        jdbcUrl = "jdbc:h2:mem:example;DB_CLOSE_DELAY=-1"
        maximumPoolSize = 10
    }
)
val db = JdbcDatabase(dataSource = dataSource, dialect = H2JdbcDialect())
```

With R2DBC, add [r2dbc-pool](https://github.com/r2dbc/r2dbc-pool) to the dependencies and put `pool` in the URL:

```kotlin
val db = R2dbcDatabase("r2dbc:pool:h2:mem:///example?initialSize=2&maxSize=10")
```

With the Spring Boot starters, Komapper uses the `DataSource` or `ConnectionFactory` that Spring Boot configures.

## Reduce the number of queries {#number-of-queries}

If you run a query for each element of a list, the number of queries grows with the list (the N+1 problem).
Komapper has no lazy loading, so this happens only where your code runs a query in a loop.
Fetch the related entities [with a join](/docs/recipes/#relationships-join) or
[with a second query](/docs/recipes/#relationships-second-query).

To change many rows in the same way, use
[a single UPDATE statement](/docs/recipes/#transactions-bulk) instead of updating each entity.

## Insert many rows {#insert-many-rows}

There are two ways to insert a list of entities:

```kotlin
// One statement: insert into department (name) values (?), (?)
db.runQuery {
    QueryDsl.insert(d).multiple(departments)
}

// One statement per entity, sent to the database 100 at a time
db.runQuery {
    QueryDsl.insert(d).batch(departments, batchSize = 100)
}
```

multiple
: Sends all rows in one statement.
Databases limit the number of bind variables in a statement, so split a large list with `chunked`.

batch
: Uses the batch feature of the driver.
The default batch size is only `10`, so specify a larger `batchSize` for a large list.
You can change the default with [executionOptions](/docs/reference/database-config/#executionoptions).

Some databases and drivers do not support one of them:

- `batch` is not available with R2DBC for H2, MariaDB, MySQL, and PostgreSQL
- `batch` is not available for entities with `@KomapperAutoIncrement` on Oracle Database and SQL Server
- `multiple` is not available for entities with `@KomapperAutoIncrement` on Oracle Database
- `multiple` cannot return the generated keys on MariaDB and SQL Server, or on MySQL with R2DBC.
  Set the `returnGeneratedKeys` option to `false` to use it

In these cases, Komapper throws an `UnsupportedOperationException`.

## Read many rows {#read-many-rows}

`runQuery` normally returns a `List`, which holds all rows in memory.
To process rows one by one, call `collect` and specify `fetchSize`:

```kotlin
db.withTransaction {
    db.runQuery {
        QueryDsl.from(e)
            .options { it.copy(fetchSize = 100) }
            .collect { flow -> flow.collect { println(it.name) } }
    }
}
```

Whether the driver really reads the rows little by little depends on the driver.
For example, the PostgreSQL JDBC driver does so only in a transaction with a `fetchSize`,
and MySQL Connector/J needs `useCursorFetch=true` in the URL.

With R2DBC, you can also get a `Flow` from the
[flowQuery](/docs/reference/database/#query-execution) function.

If you need only some of the columns, specify them with [select](/docs/reference/query/querydsl/select/#select).
If you need only some of the rows, see [Pagination](/docs/recipes/#pagination).

## Find slow queries {#find-slow-queries}

Enable the statistics to see the number of executions and the time for each SQL statement:

```kotlin
val db = JdbcDatabase(dataSource = dataSource, dialect = H2JdbcDialect(), enableStatistics = true)
// Run queries, and then:
db.config.statisticManager.getStatistics()
    .sortedByDescending { it.execTotalTime }
    .forEach { println(it) }
```

The statistics are kept in memory until you call `clear`.
See [statisticManager](/docs/reference/database-config/#statisticmanager) for details.

To examine the execution plan in a database tool, get the SQL with the arguments
from the [`org.komapper.SqlWithArgs` log](/docs/reference/logging/#orgkomappersqlwithargs)
or the [dryRun](/docs/reference/query/debugging/#dryrun) function.

To prevent a query from running too long with JDBC, set the `queryTimeoutSeconds` option.
With R2DBC, Komapper does not apply `queryTimeoutSeconds` and `maxRows`.
R2DBC has no setting for the maximum number of rows, so use `limit`.
It sets timeouts for each connection and not for each query, so use the settings of the driver or the database.
