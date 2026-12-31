---
title: "Troubleshooting"
description: "Common errors and how to fix them"
---

## Overview {#overview}

This page lists common errors and unexpected results, with their causes and fixes.

## Build errors {#build}

### `Unresolved reference` for `Meta.employee` {#unresolved-metamodel}

The metamodel has not been generated. Check the following:

- The KSP plugin is applied, and `komapper-processor` is declared with `ksp`, not `implementation`
- The class has `@KomapperEntity`, or a definition class has `@KomapperEntityDef`
- The project has been built once after the class was added. Run `./gradlew build`
- `org.komapper.core.dsl.Meta` and the generated extension property are imported. The property is in the package of the entity class

```kotlin
plugins {
    kotlin("jvm") version "..."
    id("com.google.devtools.ksp") version "..."
}

dependencies {
    ksp("org.komapper:komapper-processor:$komapperVersion")
}
```

If KSP itself reports an error, fix it first. The other errors are often a result of it.

### `Unresolved reference` for `first`, `count`, or `desc` {#unresolved-function}

These are extension or top-level functions, so they need an import.
Import functions that finish a query, such as `first`, `single`, and `map`, from `org.komapper.core.dsl.query`,
and functions used in expressions, such as `count`, `desc`, and `+`, from `org.komapper.core.dsl.operator`.

## Errors when connecting {#connection}

### `The dialect is not found` {#dialect-not-found}

Add the dialect module for your database and for JDBC or R2DBC, such as `komapper-dialect-postgresql-jdbc`.
The message shows the name of the module.
See [Dialects](/docs/reference/dialect/) for the list.

### A table is not found in an H2 in-memory database {#table-not-found}

H2 deletes an in-memory database when its last connection is closed.
Without a connection pool, that happens after each transaction or query.
Add `DB_CLOSE_DELAY=-1` to the URL, as in `jdbc:h2:mem:example;DB_CLOSE_DELAY=-1`.

### A table or column is not found in other databases {#naming}

By default, Komapper converts names to lower snake case, so `departmentId` becomes `department_id`.
Check the SQL in the log. If the names differ from your tables, specify them with `@KomapperTable` and `@KomapperColumn`,
or change [komapper.namingStrategy](/docs/reference/annotation-processing/#komappernamingstrategy).
If the database distinguishes upper and lower case or a name is a reserved word,
quote the names with the `alwaysQuote` property of these annotations.

## Errors when running queries {#runtime}

### `WHERE clause not found` {#where-not-found}

An UPDATE or DELETE query has no search condition, so Komapper stopped it to protect the other rows.
A common cause is that the argument of a comparison operator is `null`, because the condition is then left out.
Check the value before you build the query.

If you want to change all rows, call `all()` for DELETE,
or set the [allowMissingWhereClause](/docs/reference/query/querydsl/update/#options) option to `true`.

### `OptimisticLockException` {#optimistic-lock}

The entity class has a `@KomapperVersion` property, and no row matched both the ID and the version.
The row was updated or deleted after it was read, or an old copy of the entity was passed to the query.
After an update, use the entity that the query returns, because its version is incremented.
See [Handle concurrent updates](/docs/recipes/#transactions-optimistic-lock).

### `EntityNotFoundException` {#entity-not-found}

An entity without a `@KomapperVersion` property was updated or deleted, but no row has its ID.

### `UniqueConstraintException` {#unique-constraint}

A row with the same key already exists.
To skip or update the existing row instead, use
[onDuplicateKeyIgnore](/docs/reference/query/querydsl/insert/#onduplicatekeyignore) or
[onDuplicateKeyUpdate](/docs/reference/query/querydsl/insert/#onduplicatekeyupdate).

### `NoSuchElementException` or `Flow has more than one element` {#no-element}

`first` and `single` need at least one row, and `single` also fails if there are two or more.
If there may be no row, use `firstOrNull`.

### `UnsupportedOperationException` {#unsupported}

The database or driver does not support the feature, such as `returning` or `batch`. The message shows the reason.
For the limits of `batch` and `multiple`, see [Insert many rows](/docs/reference/performance/#insert-many-rows).

If there is no message, check whether `count()` without arguments is used in `having`.
Komapper 8.0.1 and earlier do not support this. Pass a column instead, as in `count(e.id)`.

## Unexpected results {#results}

### A condition is missing from the SQL {#condition-ignored}

A comparison operator whose argument is `null` is left out. To search for `null`, use `isNull`.
See [How to choose operators](/docs/recipes/#search-operators).

### `notInList` returns no rows {#empty-list}

If the list is empty, the SQL becomes `not in (null)`, which matches no rows. Leave out the condition when the list is empty.

### How to see the SQL {#see-sql}

Set the log level of the `org.komapper.Sql` category to DEBUG.
To see the arguments too, set `org.komapper.SqlWithArgs` to TRACE.
See [Logging](/docs/reference/logging/).

To see the SQL without running the query, call [dryRun](/docs/reference/query/debugging/).
