import { useEffect, useState } from 'react';

import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import type { StaticLov } from '@/services/lov.service';
import { detached } from '@/utils/detached';

/**
 * The check scale form's code lists — check scale type, and species / product / grade for the
 * summary — for the create and the record alike. A failed load leaves them empty.
 */
export const useCheckScaleLovs = () => {
  const { userToken } = useAuth();
  const [checkScaleTypeOptions, setCheckScaleTypeOptions] = useState<StaticLov[]>([]);
  const [speciesLov, setSpeciesLov] = useState<StaticLov[]>([]);
  const [productLov, setProductLov] = useState<StaticLov[]>([]);
  const [gradeLov, setGradeLov] = useState<StaticLov[]>([]);

  useEffect(() => {
    let cancelled = false;
    const apply = (type: StaticLov[], species: StaticLov[], product: StaticLov[], grade: StaticLov[]) => {
      if (!cancelled) {
        setCheckScaleTypeOptions(type);
        setSpeciesLov(species);
        setProductLov(product);
        setGradeLov(grade);
      }
    };
    const loadLovs = async () => {
      try {
        const token = await userToken();
        const [typeLov, species, product, grade] = await Promise.all([
          API.lov.getStaticLov({ tableKey: 'CHECK_SCALE_TYPE_CODE' }, token),
          API.lov.getStaticLov({ tableKey: 'SCALE_SPECIES_CODE' }, token),
          API.lov.getStaticLov({ tableKey: 'SCALE_PRODUCT_CODE' }, token),
          API.lov.getStaticLov({ tableKey: 'SCALE_GRADE_CODE' }, token),
        ]);
        apply(typeLov ?? [], species ?? [], product ?? [], grade ?? []);
      } catch {
        apply([], [], [], []);
      }
    };
    detached(loadLovs());
    return () => {
      cancelled = true;
    };
  }, [userToken]);

  return { checkScaleTypeOptions, speciesLov, productLov, gradeLov };
};
