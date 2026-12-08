import type {
  Model,
  ModelAttributes,
  ModelOptions,
  ModelStatic,
  Optional,
} from 'sequelize';
import { sequelize } from '../config/database';

export type ModelId = number;
export type DecimalString = string;

export type ModelInstance<
  TAttributes extends object,
  TCreationAttributes extends object,
> = Model<TAttributes, TCreationAttributes> & TAttributes;

export interface Timestamps {
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatedAtOnly {
  createdAt: Date;
}

export interface UpdatedAtOnly {
  updatedAt: Date;
}

export interface SoftDeletable {
  deletedAt: Date | null;
}

export type CreationOf<T extends object, K extends keyof T> = Optional<T, K>;

export const defineModel = <
  TAttributes extends object,
  TCreationAttributes extends object,
>(
  modelName: string,
  tableName: string,
  attributes: ModelAttributes<Model<TAttributes, TCreationAttributes>, TAttributes>,
  options: ModelOptions<Model<TAttributes, TCreationAttributes>> = {},
): ModelStatic<Model<TAttributes, TCreationAttributes>> =>
  sequelize.define<Model<TAttributes, TCreationAttributes>, TAttributes>(
    modelName,
    attributes,
    {
      ...options,
      tableName,
    },
  );
