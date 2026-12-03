# OpenAPI Generator template overrides (JavaSpring, generator 7.25.0)

Only the templates in this folder are overridden; everything else comes from the generator.

- `queryParams.mustache` — identical to the stock template except that `@Valid` is no longer put on
  container query parameters (`List<…>`, e.g. `sortBy` / `sortDirection` on `/clients/search`).
  Hibernate Validator 9 deprecates `@Valid` on a container and logs `HV000271` for every such
  method; enum lists have nothing to cascade into anyway. Re-copy the stock template and re-apply
  the `{{^isContainer}}` guard when the generator version changes.
- `beanValidation.mustache` — model properties. The stock template puts `@Valid` on every
  non-primitive property, including lists (whose element type already carries it, as
  `List<@Valid Item>`) and `JsonNullable<LocalDate | OffsetDateTime | BigDecimal>` values, which
  Hibernate Validator treats as containers: `HV000271` for each, and nothing to cascade into. Here
  `@Valid` is kept only on a non-list property whose type is a generated model (`isModel`), the one
  case where it validates something. List elements keep their `@Valid` from the data type; enums
  have nothing to validate.
