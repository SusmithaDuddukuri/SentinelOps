"use strict";

/**
 * Privileged session reviews
 *
 * Defines review records for privileged account sessions.
 *
 * Standalone defensive security extension foundation.
 * This module does not execute scans, modify system settings,
 * access credentials, or connect to production security systems.
 */

const definition = Object.freeze({
  key: "privileged-session-reviews",
  title: "Privileged session reviews",
  description: "Defines review records for privileged account sessions.",
  requiredFields: ["sessionId","reviewerId"]
});

function validate(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return { valid: false, errors: ["A record object is required."] };
  }

  const errors = definition.requiredFields
    .filter((field) => {
      const value = record[field];
      return value === undefined || value === null || value === "";
    })
    .map((field) => field + " is required.");

  return {
    valid: errors.length === 0,
    errors
  };
}

function createRecord(input) {
  const result = validate(input);

  if (!result.valid) {
    return {
      success: false,
      errors: result.errors
    };
  }

  return {
    success: true,
    record: {
      ...input,
      module: definition.key,
      createdAt: new Date().toISOString()
    }
  };
}

module.exports = Object.freeze({
  definition,
  validate,
  createRecord
});
