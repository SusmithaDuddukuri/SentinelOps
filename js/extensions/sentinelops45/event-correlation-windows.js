"use strict";

/**
 * Event correlation windows
 *
 * Defines time windows used by event correlation workflows.
 *
 * Standalone defensive security extension foundation.
 * This module does not execute scans, modify system settings,
 * access credentials, or connect to production security systems.
 */

const definition = Object.freeze({
  key: "event-correlation-windows",
  title: "Event correlation windows",
  description: "Defines time windows used by event correlation workflows.",
  requiredFields: ["windowName","durationSeconds"]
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
