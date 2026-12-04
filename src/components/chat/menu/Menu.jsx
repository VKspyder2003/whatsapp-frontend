import React, { Suspense, useState } from 'react';
import { Box, styled } from '@mui/material';

import Header from './Header';
import Search from './Search';
import Loader from '../../Loader/Loader';

const Conversations = React.lazy(() => import('./Conversations'));

const MenuContainer = styled(Box)`
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
`;

const ListWrapper = styled(Box)`
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
`;

const Menu = () => {
    const [text, setText] = useState('');

    return (
        <MenuContainer>
            <Header />
            <Search text={text} setText={setText} />
            <ListWrapper>
                <Suspense fallback={<Loader fill message="Loading users..." />}>
                    <Conversations text={text} />
                </Suspense>
            </ListWrapper>
        </MenuContainer>
    );
};

export default Menu;
