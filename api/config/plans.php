<?php

// SSVC has one membership: yearly. The 12 months run from the day the member's payment was submitted,
// so every member has their own expiry date. price is in RM and is only the default: the admin can change it in Payment settings.
return [
    'yearly' => ['name' => 'Annual Membership', 'price' => 50, 'months' => 12],
];
