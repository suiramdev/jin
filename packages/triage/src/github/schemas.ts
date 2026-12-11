import { Schema } from "effect";

export const LabelSchema = Schema.Struct({ name: Schema.String });

export const UserSchema = Schema.Struct({ login: Schema.String });

export const IssueTypeSchema = Schema.Struct({ name: Schema.String });

export const IssueFieldValueSchema = Schema.Struct({
  issue_field_name: Schema.optional(Schema.NullOr(Schema.String)),
  single_select_option: Schema.optional(
    Schema.NullOr(Schema.Struct({ name: Schema.String }))
  ),
});
