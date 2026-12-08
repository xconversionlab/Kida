-- Replace the obsolete public-URL requirement with private evidence checks.
-- A Captain may be approved only after Operations confirms all seven checks and
-- required private files exist for the exact applicant under review.
CREATE OR REPLACE FUNCTION public.kida_validate_captain_approval_evidence()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  application_row record;
  missing_kind text;
BEGIN
  IF NEW.new_status = 'approved' THEN
    IF NEW.document_checks->>'captainPhoto' IS DISTINCT FROM 'true'
       OR NEW.document_checks->>'identity' IS DISTINCT FROM 'true'
       OR NEW.document_checks->>'drivingLicence' IS DISTINCT FROM 'true'
       OR NEW.document_checks->>'commercialPermit' IS DISTINCT FROM 'true'
       OR NEW.document_checks->>'insurance' IS DISTINCT FROM 'true'
       OR NEW.document_checks->>'fitnessPuc' IS DISTINCT FROM 'true'
       OR NEW.document_checks->>'vehicleRegistration' IS DISTINCT FROM 'true'
    THEN
      RAISE EXCEPTION 'Operations must verify Captain identity, photo, licence, RC, commercial permit, insurance, fitness and PUC before approval';
    END IF;

    SELECT a.user_id, a.licence_identifier, a.licence_expires_on,
           a.commercial_permit_expires_on, a.insurance_expires_on,
           a.fitness_expires_on, a.puc_expires_on
      INTO application_row
      FROM public.kida_captain_applications a
     WHERE a.id = NEW.application_id AND a.user_id = NEW.applicant_user_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Captain application and applicant do not match';
    END IF;

    SELECT required.kind
      INTO missing_kind
      FROM unnest(ARRAY[
        'profile_photo',
        'driving_licence_front',
        'driving_licence_back',
        'vehicle_rc',
        'commercial_permit',
        'insurance'
      ]) AS required(kind)
     WHERE NOT EXISTS (
       SELECT 1
         FROM public.kida_captain_documents d
        WHERE d.captain_user_id = application_row.user_id
          AND d.kind = required.kind
     )
     LIMIT 1;
    IF missing_kind IS NOT NULL THEN
      RAISE EXCEPTION 'Missing required private Captain document: %', missing_kind;
    END IF;

    IF application_row.licence_identifier IS NULL
       OR char_length(trim(application_row.licence_identifier)) < 4 THEN
      RAISE EXCEPTION 'A verified driving-licence identifier is required before approval';
    END IF;
    IF application_row.licence_expires_on IS NULL
       OR application_row.licence_expires_on < current_date THEN
      RAISE EXCEPTION 'Driving licence must have a current validity date';
    END IF;
    IF application_row.commercial_permit_expires_on IS NULL
       OR application_row.commercial_permit_expires_on < current_date THEN
      RAISE EXCEPTION 'Commercial permit must have a current validity date';
    END IF;
    IF application_row.insurance_expires_on IS NULL
       OR application_row.insurance_expires_on < current_date THEN
      RAISE EXCEPTION 'Vehicle insurance must have a current validity date';
    END IF;
    IF application_row.fitness_expires_on IS NOT NULL
       AND application_row.fitness_expires_on < current_date THEN
      RAISE EXCEPTION 'Fitness certificate has expired';
    END IF;
    IF application_row.puc_expires_on IS NOT NULL
       AND application_row.puc_expires_on < current_date THEN
      RAISE EXCEPTION 'PUC certificate has expired';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.kida_validate_captain_approval_evidence() IS
  'Approvals require private KYC document records and verified current documents; no public photo URL is used.';
